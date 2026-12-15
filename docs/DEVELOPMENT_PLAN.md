# Development Plan

> **Status: DRAFT, awaiting approval (2026-12-14).**
> No project requirements have been approved yet. Everything below is proposed and must be confirmed before implementation begins. Items marked "Open question" need a decision from the project owner.

## 1. Project Goals

Proposed:
- Let a user submit a long URL and receive a short link.
- Redirect anyone who opens the short link to the original URL.
- Keep the system simple, secure and maintainable, following AGENTS.md.

### Open questions (must be answered before Phase 1 is complete)

1. **Interface:** API only, web UI only, or both?
2. **Users:** Anonymous use, or user accounts with sign-in?
3. **Custom aliases:** Can users choose their own short code?
4. **Analytics:** Should clicks be counted? If so, which data (count only, or time, referrer, location)?
5. **Expiry:** Should links expire or be deletable?
6. **Abuse protection:** Rate limiting, URL validation, blocking malicious domains?
7. **Technology stack:** Frontend decided: Next.js + TypeScript (ADR-002) with Tailwind CSS (ADR-003). Backend, database and testing tools still open.
8. **Deployment target:** Where will it run (local only, a cloud provider, a container)?
9. **Short domain:** Is there a dedicated short domain?

## 2. Development Phases

### Phase 1: Discovery and Foundation
- [ ] Finalize requirements (answer the open questions above).
- [ ] Identify target users.
- [ ] Finalize technology stack and record it in DECISIONS.md.
- [ ] Establish architecture in ARCHITECTURE.md.
- [x] Set up repository (git repository initialized).
- [x] Document coding standards (AGENTS.md, CLAUDE.md, docs/).
- [x] Frontend linting (ESLint) and type checking (TypeScript strict) configured.
- [ ] Configure formatting (no formatter chosen yet).
- [ ] Configure linting and type checking for the backend (once chosen).
- [ ] Configure the testing framework for the chosen stack.

### Phase 2: Core Infrastructure
- [ ] Project scaffolding for the chosen stack.
- [ ] Environment configuration (`.env` handling, example file).
- [ ] Database setup and first migration.
- [ ] Backend application setup.
- [x] Frontend setup: basic Next.js + TypeScript scaffold in `frontend/` (2026-12-14).
- [x] Home page UI with navbar, footer and light/dark theme (2026-12-15, ADR-005). Presentational only; the URL form is not connected to a backend.
- [x] Navbar pages: Features, Plans, About us, Contact us (2026-12-15). Plan prices and limits are placeholders awaiting approval. The Domain and Resources pages were built, then replaced by About us and Contact us at the owner's request.
- [ ] Contact form sending (needs the backend).
- [ ] Legal pages: Privacy policy, Terms of service (need real legal text).
- [ ] Consistent error handling and input validation.
- [ ] Authentication infrastructure (only if user accounts are approved).

### Phase 3: Core Features (proposed)
- [ ] Create a short link from a valid long URL.
- [ ] Generate unique, collision-safe short codes.
- [ ] Redirect from a short code to the original URL.
- [ ] Return a clear "not found" response for unknown codes.
- [ ] Validate submitted URLs (reject invalid or unsafe schemes).

### Phase 4: Optional Features (each requires approval)
- [ ] Custom aliases.
- [ ] Click counting and analytics.
- [ ] Link expiry and deletion.
- [ ] User accounts and per-user link management.
- [ ] Rate limiting and abuse protection.

### Phase 5: Quality Assurance
- [ ] Unit tests for short-code generation and URL validation.
- [ ] Integration and API tests for create and redirect flows.
- [ ] End-to-end tests (if a web UI exists).
- [ ] Security review (open redirect, injection, abuse).
- [ ] Performance review of the redirect path.
- [ ] Accessibility review (if a web UI exists).

### Phase 6: Production and Deployment
- [ ] Production configuration.
- [ ] Environment and secret configuration.
- [ ] Deployment.
- [ ] Monitoring and logging.
- [ ] Final verification.

## 3. Milestones

| Milestone | Completion criteria | Status |
|---|---|---|
| M0: Documentation system | Engineering rules and docs exist and are audited | Done (2026-12-14) |
| M1: Requirements and stack approved | Open questions answered; stack recorded in DECISIONS.md | Pending |
| M2: Project skeleton runs | App starts locally; lint, type check and test commands run | Pending |
| M3: Shorten and redirect work | Core features implemented and tested | Pending |
| M4: Approved optional features | Each approved Phase 4 item implemented and tested | Pending |
| M5: Deployed | Running in the agreed environment and verified | Pending |

## 4. Dependencies and Risks

- **Blocker:** Requirements and technology stack are not yet approved. No implementation can start until M1.
- **Risk:** Open redirect and phishing abuse are inherent to URL shorteners. Validation and abuse protection must be considered early.
- **Risk:** Short-code collisions. The generation strategy must guarantee uniqueness.

## 5. Development Rules

- Prioritize work based on dependencies and business value.
- Break large features into manageable tasks.
- Do not mark incomplete tasks as completed.
- Update this document when project scope changes.
- Do not implement unrelated features simultaneously.
- Verify important milestones before moving forward.

The AI must keep this roadmap synchronized with approved project requirements.
