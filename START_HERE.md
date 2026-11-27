# Start here
This kit is a product specification, not a finished application. Source files are bundled unchanged. Extract the ZIP into an empty project folder, open that folder in VS Code, launch Claude Code there and paste PROMPT.md. Claude should inspect the workbook and brief before creating code. Keep docs and source in the project; do not serve source/ as public static files.

## Setup sequence
1. Install Node.js LTS, Git and Claude Code using official instructions; sign in to Claude Code. Verify `node -v`, `git --version`, `claude --version`.
2. Create a Supabase project and a Gemini API key when the implementation reaches integration. Never paste secrets into chat or commit them. Use `.env.local` and an `.env.example` containing names only. Proposed names: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, GEMINI_API_KEY, GEMINI_MODEL; service-role key only if truly required in a server-only importer. Keep secrets out of logs.
3. Start with the prompt and review the phase plan. Run locally before deployment. Use a private repository if source data is included. For evaluator access, provide a scoped demo account/workspace and reset mechanism, not admin credentials.
4. Follow implementation phases and run the acceptance tests. Deploy only after verification and approval. The user must create accounts/credentials and authorize deployment; this kit does not do that.

## Reading order
CLAUDE.md → source/ → docs/GROWTH_STRATEGY.md → KPI_DEFINITIONS.md → PRD.md → ARCHITECTURE.md → DATABASE_SCHEMA.md → AI_COPILOT.md → DESIGN_SYSTEM.md → IMPLEMENTATION_PLAN.md → TEST_CASES.md. README_TEMPLATE.md is a submission scaffold, not evidence of completed work.

## Source versus decisions
The workbook is synthetic CampusFest 2025 (12–13 April), history 15 Jan–20 Apr 2025. The brief requires a tier-1 Indian city; Kolkata is a proposed choice pending user approval (college networks, transit and student audience are hypotheses; no market-size research has been performed). Strategy targets and budgets for a future event are proposals, not historical facts. Do not overwrite source targets with forecasts. Venue capacity is unknown and must be entered/validated before declaring feasibility.
