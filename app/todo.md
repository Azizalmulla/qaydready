# XBRL Readiness Integration — Reports + Stat Card Modal + Demo

## Development Tasks

### Reports Dropdown — Add XBRL Readiness Report
- [ ] Backend: add `GET /api/v1/firm-admin/xbrl-readiness-report` endpoint returning firm-wide XBRL readiness breakdown (by client, by member)
- [ ] Frontend: add `handleDownloadXbrlReadinessReport` + PDF generator (reuse jsPDF pattern from existing compliance report)
- [ ] Frontend: add new DropdownMenuItem "XBRL Readiness Report" in FirmAdminDashboard Reports dropdown

### XBRL Readiness Stat Card Modal
- [ ] Frontend: make the XBRL readiness stat card clickable → opens `XbrlReadinessModal`
- [ ] Backend: add `GET /api/v1/firm-admin/xbrl-readiness-detail` endpoint returning per-client and per-member XBRL readiness breakdown
- [ ] Frontend: build `XbrlReadinessModal.tsx` with two tabs: By Client | By Member; each row shows ready count, total, %, progress bar

### Demo Page Updates
- [ ] Frontend: add hardcoded XBRL readiness stat card to Demo dashboard section with realistic %
- [ ] Frontend: add "XBRL Readiness Report" item to Demo Reports dropdown (generates sample PDF)

### Verify
- [ ] Run `pnpm run lint` + `pnpm run build`
- [ ] Run `python -m py_compile` on changed backend files