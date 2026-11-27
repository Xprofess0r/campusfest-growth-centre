# Product requirements
## Objective and scope
Single-event growth command center for marketing manager and team. North Star unique verified external attendees. Required: analytics, campaign management, tasks, decisions, embedded AI. Proposed extras experiments, simulator, alerts. No live messaging, payment, ticketing or external integrations required. Desktop-first responsive.

## Routes and acceptance
| Route | Requirements |
|---|---|
| /overview | Mode/date/campaign filters, KPI cards, target vs actual, funnel, daily trend, spend and remaining budget, insights with links; all from shared engine |
| /campaigns | All seven historical campaigns, sortable comparison, search, detail, plan CRUD, owner/status/budget; historical metrics read-only; editable simulated daily activity in separate workspace |
| /experiments | Five seeded proposed experiments, hypothesis, cohorts, thresholds, budget, dates, owner, observations, decision; no fabricated outcomes |
| /tasks | Kanban and list, create/edit/status/owner/deadline/priority, linked campaign/experiment, persistence and filters |
| /forecast | Baseline/base/stretch presets, editable U/R/S/W/spend/capacity, projected attendees and CPA, save scenario, compare assumptions |
| /copilot | Persistent or session chat, current context chips, data-grounded answers, tool evidence, follow-ups, task proposal and confirmation |
| /settings | Workspace mode, demo reset with confirmation, source audit summary, budget/target settings for plan, data provenance |

## User journeys
1. Select historical date, inspect funnel and campaign comparison; change date, verify target version and observations update.
2. Enter demo workspace, edit a campaign planned budget; totals and remaining planned budget update immediately and survive refresh. Posted historical spend unchanged. Add simulated daily spend or check-in through validated data entry; actual demo metrics update, historical mode unchanged.
3. Ask AI which campaign is inefficient; inspect cited metrics, ask follow-up about reallocation; AI proposes task; confirm once; task appears on board after refresh. Reject proposal => no write.
4. Change forecast show-up rate and compare to historical cost; save scenario. Forecast does not mutate actual data.
5. Ask unsupported creative-level or causal question; AI states missing fields and suggests data needed.

## Acceptance / UX
Loading, empty, error, permission and missing-data states for every view. Filters consistent across analytics and copilot. Source date range and mode visible. Historical targets vs proposed targets clearly labeled. Budget planned and posted separated. Budget changes transactional; reject invalid or over-ceiling plan unless explicit approved policy (default block). No deletion of source. Soft-delete editable plans/tasks if needed. Audit changes with timestamps. Accessible keyboard navigation, labeled forms, responsive tables. Provide demo account or isolated demo workspace; no public shared unrestricted writes. P0 analytics, import, campaign/task persistence, AI grounding and confirmed actions. P1 experiments, forecast, alerts. P2 animations/integrations.
