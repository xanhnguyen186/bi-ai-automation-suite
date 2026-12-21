# Automated Overdue Order Detection & Team Escalation with PostgreSQL, Google Sheets & AI

**An automated operations workflow that detects overdue orders, assigns responsibility, prioritises exceptions and sends each team an AI-assisted daily alert.**

![Proposed workflow diagram](docs/workflow_diagram.png)

## 📋 Overview

An overdue order can require different actions depending on where the delay occurs. A missed seller handover requires Seller Operations to follow up, while a parcel already with the courier requires Logistics to investigate.

This workflow automates the daily monitoring process, combining SQL-based detection, configurable business rules and AI-generated summaries to help operations teams decide which orders need attention first.

**Stack:** n8n · PostgreSQL · Google Sheets · OpenAI · JavaScript · Gmail

## ⚠️ The problem

In many operations teams, monitoring overdue orders involves manually exporting data, checking deadlines, identifying responsible teams and sending follow-up emails.

This creates several operational challenges:

- Delays may go unnoticed until customers raise complaints.
- Different staff may apply inconsistent escalation rules.
- Large volumes of exceptions make prioritisation difficult.
- Repeated notifications can lead to alert fatigue.
- Limited historical tracking makes it difficult to identify unresolved cases.

The goal is to automate routine monitoring while keeping operational decisions consistent, explainable and traceable.

## 📦 What it delivers

- **Automated exception detection** — identifies overdue orders at different stages of fulfilment.
- **Rule-based escalation** — assigns ownership, severity, response deadlines and recommended actions.
- **Prioritised team alerts** — sends each team a ranked list of up to 10 orders requiring attention.
- **AI-generated summaries** — highlights where delays are concentrated and which order should be handled first.
- **Exception logging** — records every flagged order in Google Sheets for follow-up and analysis.

### Example email alert

![Email alert](docs/email_alert.png)

### Exception log

![Exception log](docs/log.png)

## 🚨 Detection and escalation logic

### 1. Identify overdue orders

PostgreSQL checks order events against their expected deadlines using a configurable reporting date.

| Exception | Detection rule |
|---|---|
| Seller handover overdue | The order has been approved, the seller's shipping deadline has passed and no courier handover has been recorded by the reporting date |
| Delivery overdue | The order has been handed to the courier, the estimated delivery date has passed and delivery has not been recorded by the reporting date |

Cancelled and unavailable orders are excluded. A 90-day lookback keeps the monitoring focused on recent orders.

### 2. Determine severity

Each exception receives a severity level based on the number of days overdue.

| Severity | Days overdue | Priority |
|---|---|---|
| Normal | 1–2 days | Standard follow-up |
| High | 3–6 days | Prioritised follow-up |
| Critical | 7+ days | Highest priority |

Orders are ranked by severity, days overdue and order value.

### 3. Assign ownership and actions

Business rules are maintained in an external Google Sheets escalation table.

| Exception type | Owner | Response deadline | First action |
|---|---|---|---|
| Seller handover overdue | Seller Ops | 24 hours | Contact the seller and confirm the shipping date |
| Delivery overdue | Logistics | 24 hours | Request a tracking update and notify the customer |

Operations teams can adjust ownership, severity thresholds, response deadlines and recommended actions without modifying the workflow code.

## 🧩 Current n8n implementation

![Current n8n workflow](docs/delivery_workflow.png)

| Node | Responsibility |
|---|---|
| Manual / Schedule Trigger | Starts the monitoring process |
| Edit Fields | Sets the reporting date (`as_of_date`) |
| Execute a SQL Query | Identifies overdue orders and calculates days overdue |
| Escalation Rules | Retrieves business rules from Google Sheets |
| Route and Rank | Assigns severity and ownership, groups orders by team and calculates summary statistics |
| IF | Checks whether any exceptions require processing |
| Write Owner Summary | Generates a two-sentence summary for each team using the supplied facts |
| Build Message | Combines the summary, response deadline, first action and ranked orders into an HTML email |
| Gmail | Sends the alert for each team |
| Prepare Log | Converts grouped exceptions into individual order records |
| Append Row in Sheet | Records flagged orders in the exception log |

## 🧠 AI design and grounding

The workflow separates operational decisions from language generation.

SQL and JavaScript determine which orders are overdue, how urgent they are and who should respond. The language model receives the calculated facts and turns them into a short operational summary.

### AI grounding

The model receives team-specific information from two sources.

| Source | Information supplied |
|---|---|
| Operational data | Total overdue orders, severity counts, affected states, sellers, highest-priority order, order value and days overdue |
| Business rules | Responsible team, response deadline and approved first action |

### AI responsibilities

- Summarise the main pattern in overdue orders.
- Highlight where exceptions are concentrated.
- Identify the highest-priority order and explain why it requires attention.
- Produce a concise, readable summary using the supplied facts.

### AI boundaries

The system prompt instructs the model to:

- Use only the supplied numbers and names.
- Avoid calculating or inventing additional figures.
- Follow a consistent two-sentence format.

The workflow retains control over detection, severity, ownership, ranking and email recipients.

## 🔄 Proposed workflow improvements

The proposed design extends the existing implementation with additional checks to improve reliability and reduce unnecessary notifications.

### 1. Data quality and rule validation

Before processing an exception, check whether the underlying data and escalation rules are reliable.

- Validate missing or inconsistent order timestamps.
- Check seller-level deadlines for orders involving multiple sellers.
- Identify missing or duplicate escalation rules.
- Validate severity thresholds, ownership and response deadlines.
- Route ambiguous cases to manual review.

### 2. Historical tracking and duplicate prevention

Compare newly detected exceptions with previously recorded cases to determine whether another notification is necessary.

| Scenario | Workflow action |
|---|---|
| Newly detected exception | Send an initial alert |
| Previously alerted and unchanged | Suppress the notification until a reminder is due |
| Severity increases | Send an updated escalation |
| Response deadline exceeded | Escalate to the designated reviewer |
| Exception resolved | Update the case status and close the exception |
| Same workflow run repeated | Prevent duplicate notifications |

Historical records would also provide additional grounding for the AI to highlight recurring delays, changes in workload and unresolved cases.

### 3. AI output validation and fallback

Add a validation step before sending the email.

| Validation check | Expected behaviour |
|---|---|
| Numerical accuracy | Confirm that reported figures match the calculated data |
| Order identification | Confirm that the referenced order matches the highest-ranked order |
| Business rules | Verify that any stated action and deadline match the escalation table |
| Unsupported claims | Reject explanations that cannot be supported by the available evidence |
| Invalid or unavailable AI output | Generate a predefined summary from verified data |

This allows the monitoring process to continue even when the AI service is unavailable or produces an unreliable response.

## 🔑 Key design decisions

**Rule-based operational decisions**

Overdue detection, severity and ownership follow explicit business rules. This makes each decision reproducible and easier to audit.

**Historical replay**

The dataset ends in 2018. A configurable reporting date allows the workflow to simulate daily operations using recorded event timestamps.

For example, an order can appear overdue on one reporting date and disappear from the exception list after delivery is recorded.

**Configurable business rules**

The escalation table acts as a central reference for operational procedures, allowing teams to maintain their own rules independently of the workflow.

**Controlled use of AI**

The language model summarises pre-calculated facts. Operational decisions remain in SQL and JavaScript, reducing the impact of incorrect AI-generated information.

**Focused notifications**

Each team receives its own prioritised list, capped at 10 orders, while the complete set of exceptions is retained in the log.

## 🧪 Testing and evaluation

The current detection logic was tested using a small set of constructed orders and historical reporting dates.

Further evaluation is planned across the following areas.

| Metric | What it measures |
|---|---|
| Detection accuracy | Whether overdue orders are correctly identified |
| Routing accuracy | Whether exceptions reach the correct team |
| Severity accuracy | Whether priority levels match the configured thresholds |
| Duplicate alert rate | Frequency of unnecessary repeated notifications |
| AI factual accuracy | Whether generated statements match the supplied evidence |
| Fallback success rate | Whether alerts can still be generated when AI fails |
| Processing time | Time required to complete each monitoring run |

## 🗂️ Data and limitations

**Dataset:** [Brazilian E-Commerce Public Dataset by Olist](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce)

- The dataset is historical and covers 2016–2018.
- Courier names and individual staff assignments are unavailable.
- Email addresses are placeholders for demonstration purposes.
- Severity thresholds and response deadlines are illustrative business rules.
- Order-level courier timestamps limit the ability to establish individual seller responsibility for multi-seller orders.
- Historical cancellation timing cannot be fully reconstructed from the final order status.
- The current implementation records flagged orders. Automated resolution tracking and duplicate prevention are proposed enhancements.

## 🛠️ Skills demonstrated

SQL · PostgreSQL · JavaScript · n8n Workflow Automation · Operational KPI Design · SLA Management · Business Rule Implementation · Exception Monitoring · AI Grounding · Prompt Engineering · Automated Reporting · Audit Logging

## 📁 Repository contents

- [`sql/`](sql/) — overdue order detection and exception queries
- [`scripts/`](scripts/) — routing, prioritisation, email generation and logging
- [`prompts/`](prompts/) — AI summary system prompt
- [`docs/`](docs/) — workflow diagrams, email examples and exception log screenshots

[Back to the portfolio](../README.md)
