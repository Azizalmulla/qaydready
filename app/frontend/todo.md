# Refinement Plan

## Development Tasks
- [ ] 1. Comprehensive Arabic translation audit — find hardcoded English strings across Dashboard and components, add i18n keys (both EN + AR), wire them up
- [ ] 2. RTL layout polish — audit directional icons (arrows, chevrons) for rtl-mirror, verify mx→mr/ml consistency, flex-row-reverse where needed, alignment across Dashboard, Header, InvoiceTable, ClientFilesSection
- [ ] 3. Invoice Detail page — complete Arabic translations for all sections (header actions, field labels, status badges, edit mode, toasts) and verify RTL layout integrity
- [ ] 4. Performance optimization — code-split 1.6MB main bundle via dynamic imports for route-level pages (Dashboard, InvoiceDetail, Demo) and configure manualChunks in vite.config
- [ ] 5. Final verification — run `pnpm run lint` + `pnpm run build`, confirm bundle size reduction, spot-check EN and AR modes

## Notes
- Keep changes minimal and scope-focused; don't redesign pages.
- Reuse existing i18n context, add keys without breaking current callers.
- For code-splitting, use `React.lazy` + `Suspense` fallback consistent with existing loaders.