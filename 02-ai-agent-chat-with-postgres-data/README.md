# AI Agent to Chat with E-commerce Sales & Delivery Data using Text-to-SQL, Supabase & OpenAI

**Ask business questions in plain English and receive data-backed answers and visualisations through a conversational Text-to-SQL agent.**

Built with n8n, Supabase (PostgreSQL), OpenAI, Google Sheets and QuickChart.
![AI analytics agent workflow](docs/workflow_diagram.png)

## 📋 Overview

Sales and operations teams frequently need answers to questions about revenue, product performance and delivery delays. Answering these questions often requires an analyst to write SQL, check the results and prepare a visualisation.

This project explores how an AI agent can automate that process while maintaining control over database access, calculation accuracy and the reliability of its answers.

The agent interprets natural-language questions, decides when to retrieve data, generates SQL through a dedicated database tool and presents the results in a conversational format.

## ⚠️ The business problem

- Existing dashboards cannot cover every business question.
- Repeated analytical requests consume analysts' time.
- Business users may lack the SQL knowledge needed to explore data independently.
- AI-generated SQL can produce incorrect results or attempt unauthorised operations.
- LLMs can misinterpret query results or introduce unsupported claims.

The objective is to make business data more accessible while keeping analytical outputs accurate, traceable and verifiable.

## ✨ What it can answer

| Business area | Example question |
|---|---|
| Revenue | What was total revenue last month? |
| Product performance | Which 10 categories generated the most revenue? |
| Delivery performance | What percentage of orders arrived late in each state? |
| Operational bottlenecks | Which delivery stage takes the longest? |
| Customer behaviour | How many unique customers placed an order? |
| Trends | How did monthly revenue change in 2017? |

The assistant can return a short written answer, a ranked comparison or a chart depending on the question and available data.

## 🧠 Agent architecture

The system follows a single-agent architecture with a dedicated database tool, conversation memory and independent validation steps.

The agent decides what information is needed and how to present it. SQL and application code handle calculations, data retrieval and validation.

### Proposed workflow

![AI analytics agent workflow](docs/workflow_diagram.png)

The proposed architecture extends the current n8n implementation with result caching, business rule validation, independent grounding checks and controlled self-correction.

### 1. Understand the request

The agent interprets the user's question using the current message and relevant conversation history.

| Request type | Agent behaviour |
|---|---|
| Greeting or general enquiry | Respond directly without querying the database |
| Ambiguous question | Ask for clarification |
| Supported data question | Identify the required metric, period, filters and grouping |
| Follow-up question | Use conversation context to reconstruct the complete request |
| Unsupported question | Explain what information is unavailable |

This allows the agent to select actions dynamically and avoid unnecessary database calls.

### 2. Check previously verified results

*Planned enhancement*

Before generating SQL, the workflow checks whether a previous verified result can answer the request.

A cached result can be reused when the following conditions are satisfied.

- The requested metric and business definition match.
- The reporting period, filters, grouping and ranking match.
- The underlying dataset and metric definitions are up to date.
- The user has permission to access the result.
- The stored result contains all information required for the answer.

For example, a user asking for revenue by category and subsequently requesting a chart of the same figures should be able to reuse the existing results.

Conversation memory provides context, while the result cache stores verified database outputs.

This approach aims to reduce repeated SQL generation, database workload, token consumption and response time.

### 3. Generate and validate SQL

When new data is required, the agent sends a complete, self-contained question to the database sub-workflow.

The SQL generator receives contextual information through its system prompt.

- Approved database tables and columns.
- Table relationships and join conditions.
- Business metric definitions.
- Date and currency handling rules.
- Worked SQL examples.
- Unsupported analytical requests.

The generated SQL passes through a separate validation step before execution.

| Validation | Purpose |
|---|---|
| Statement type | Restrict queries to read-only analytical statements |
| Single statement | Prevent multiple SQL statements from being executed |
| Approved tables | Restrict access to the five permitted tables |
| Restricted keywords | Block data modification and administrative operations |
| Row limits | Control the volume of returned data |
| Business rules — planned | Check whether the SQL matches the requested metric and filters |

For example, a revenue query may execute successfully while incorrectly including cancelled orders. Business rule validation is designed to identify this type of analytical error before execution.

### 4. Retrieve and prepare evidence

The approved query runs against PostgreSQL.

The database tool returns a structured result containing the query status, retrieved rows and row count.

The proposed workflow also preserves the original query results, reporting period, filters and source information for independent verification.

All numerical calculations are performed using SQL or application code.

### 5. Generate the answer

The agent interprets the retrieved evidence and prepares a concise response appropriate to the user's question.

The response should include relevant figures, reporting periods, filters and any material limitations.

For analytical questions, the agent selects an appropriate visualisation.

| Visualisation | Intended use |
|---|---|
| Bar chart | Rankings and category comparisons |
| Line chart | Trends over time |
| Pie chart | Complete parts of a whole |
| Text only | Single figures and simple answers |

The agent should distinguish observed patterns from possible explanations and avoid claiming that the data proves an underlying cause without supporting evidence.

### 6. Verify the answer against the evidence

*Planned enhancement*

An independent grounding check compares the AI-generated answer with the original database results before the response reaches the user.

The verification process covers three areas.

| Check | What is verified |
|---|---|
| Format | All required response fields are present |
| Evidence | Figures, category names, dates and factual claims are supported by the query results |
| Visualisation | Chart labels, values and ordering correspond to the original results |

The proposed chart-building script retrieves numerical values directly from verified database rows. The agent selects the chart type and relevant fields.

If verification fails, the agent receives details of the discrepancy and is allowed one correction attempt.

If the answer still fails verification, the workflow withholds the unreliable figures and recommends analyst review.

### 7. Deliver and log the response

The verified response is returned to the user through the chat interface.

The current workflow logs the question, generated SQL and execution status in Google Sheets.

Additional logging is planned for cache usage, validation outcomes, correction attempts, response time and model usage.

## 💬 A conversation with the assistant

### 1. Greeting and capability discovery

The agent explains what it can answer and the available reporting period without calling the database.

![Greeting](docs/greeting.png)

### 2. Direct data retrieval

**User:** Count total orders.

The agent retrieves the order count through the database tool and returns a concise answer with the reporting period.

![Total order count](docs/direct.png)

### 3. Handling ambiguous questions

**User:** Top sold products?

The agent recognises that the request is missing important information.

It asks whether the user wants to rank products by units sold or delivered revenue and which reporting period to use.

It also explains that the dataset contains product IDs and categories but does not include individual product names.

![Clarifying question](docs/clarification.png)

### 4. Contextual follow-up and visualisation

The user clarifies the requested metric, product grouping and reporting period.

The agent uses the conversation context to retrieve the relevant data, summarise the leading categories and present a ranked bar chart.

![Top categories by delivered revenue](docs/chart_answer.png)

## 🧩 Current n8n implementation

The implementation consists of two connected workflows. The main workflow manages conversation, tool selection and answer verification, while the database sub-workflow handles SQL generation, validation, self-correction and data retrieval.

### Main workflow

![Main n8n workflow](docs/main_workflow_n8n.png)

| Node | Responsibility |
|---|---|
| Chat Trigger | Receives the user's message |
| Data Analyst AI Agent | Interprets user intent and decides whether to answer directly, clarify the request, reuse previous results or query the database |
| OpenAI Chat Model | Provides language understanding, reasoning and response generation |
| Postgres Chat Memory | Maintains conversation history to support contextual follow-up questions and reduce unnecessary database calls |
| Database Query Tool | Sends a complete, self-contained analytical request to the database sub-workflow |
| Structured Output Parser | Enforces a consistent JSON response structure containing answer text and optional chart specifications |
| Grounding Check | Compares chart labels and numerical values against original database evidence, rebuilds supported responses and withholds unverified figures |
| Format Response | Validates chart structure, formats the final response and generates the QuickChart image link |

### Database sub-workflow

![Database sub-workflow](docs/sub_workflow_n8n.png)

| Node | Responsibility |
|---|---|
| Workflow Trigger | Receives the analytical question from the main agent |
| SQL Query Generator | Generates a PostgreSQL query using the database schema, table relationships, business definitions and worked examples |
| Anthropic Chat Model | Provides the language model for SQL generation and correction |
| Query Validation | Checks generated SQL against permitted operations, approved tables, allowed functions and row limits |
| Valid? | Routes approved queries to execution and rejected queries to retry assessment |
| Can Retry? | Allows one correction attempt for recoverable validation errors and stops restricted or repeatedly unsuccessful requests |
| Execute a SQL Query | Executes validated SQL and performs numerical calculations directly in PostgreSQL |
| Format Result | Preserves database evidence, identifies missing or empty results, flags truncated data and assigns an execution status |
| Append Row in Sheet | Logs the question, generated SQL, execution status and result metadata for monitoring and traceability |
| Edit Fields | Returns structured database evidence and execution metadata to the main agent for response generation and grounding checks |

## 🗂️ Data and limitations

**Dataset:** [Brazilian E-Commerce Public Dataset by Olist](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce)

The project uses five relational tables.

| Table | Description |
|---|---|
| `orders` | Order status and fulfilment timestamps |
| `order_items` | Individual items, prices and freight values |
| `customers` | Customer identifiers and locations |
| `products` | Product identifiers and categories |
| `product_category_name_translation` | English translations of product categories |

The dataset contains approximately 100,000 historical orders from 2016 to 2018.

### Limitations

- The selected tables do not contain returns, refunds, review scores or product costs.
- Relative dates are interpreted against the latest order date in the dataset.
- Historical data limits the evaluation of real-time cache freshness.
- The current SQL validator uses pattern-based checks and cannot guarantee complete SQL safety or analytical correctness.
- The current structured output parser checks response structure without independently verifying factual accuracy.
- Automated grounding checks may still miss misleading interpretations or errors in the underlying data.
- The project uses public data and has not been validated for production use with confidential business information.

## 🛠️ Skills demonstrated

| Area | Skills |
|---|---|
| AI agent development | Tool calling, dynamic routing, conversational memory, workflow orchestration |
| Prompt engineering | Schema grounding, business context, few-shot prompting, structured outputs |
| Data analytics | Text-to-SQL, relational modelling, KPI definitions, analytical reasoning |
| Responsible AI | Query restrictions, uncertainty handling, validation and traceability |
| Automation | n8n, JavaScript, PostgreSQL, Supabase, Google Sheets and QuickChart |

## 📁 Repository contents

- [`prompts/`](prompts/) — AI agent and SQL generator system prompts.
- [`scripts/`](scripts/) — SQL validation, result formatting and chart generation.
- [`docs/`](docs/) — Architecture diagram, workflow screenshots and conversation examples.

[Back to the portfolio](../README.md)
