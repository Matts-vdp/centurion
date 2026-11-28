The plan is in `.centurion/pages/plan.html`. Nothing is built yet. The UI already shows only the folder's last name in most places. The plan covers the places where full paths still show: tooltips and menus, the Files panel roots, tool lines, schedules, and the agent tools. It has seven steps.

The page has 5 questions to answer before I start:
- **Source:** where repo names come from (git, a config map, or both).
- **Subfolders:** how a folder below a repo's top level is shown.
- **Agent tools:** whether they accept and return repo names.
- **Same name:** how two repos with the same name are told apart.
- **Hue:** which name sets an expert's colour.

The text checks passed. No Page panel was open, so the layout check (including narrow width) didn't run.