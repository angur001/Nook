import { confirmDialog, h } from "../dom.ts";
import { archivedProjects, deleteProject, setArchived, timeAgo } from "../model.ts";
import { go, refresh } from "../router.ts";
import { data, save } from "../store.ts";

export function archiveView(): HTMLElement {
  const projects = archivedProjects(data);
  return h(
    "main",
    { class: "page page-narrow" },
    h(
      "header",
      { class: "page-header" },
      h("button", { class: "btn btn-ghost", onclick: () => go({ name: "home" }) }, "← Projects"),
    ),
    h("h1", { class: "project-title" }, "Archive"),
    projects.length === 0
      ? h("p", { class: "muted" }, "Nothing archived.")
      : h(
          "ul",
          { class: "archive-list" },
          projects.map((p) =>
            h(
              "li",
              { class: "card archive-item", style: `--project-color: ${p.color}` },
              h(
                "div",
                {},
                h("h2", { class: "card-title" }, p.name),
                h("p", { class: "muted" }, `Last updated ${timeAgo(p.updatedAt)} · ${p.checkpoints.length} checkpoints`),
              ),
              h(
                "div",
                { class: "row-end" },
                h(
                  "button",
                  {
                    class: "btn",
                    onclick: () => {
                      setArchived(data, p.id, false);
                      save();
                      refresh();
                    },
                  },
                  "Restore",
                ),
                h(
                  "button",
                  {
                    class: "btn btn-danger-ghost",
                    onclick: async () => {
                      const ok = await confirmDialog(
                        `Delete "${p.name}" for good? Its checkpoints and tasks will be gone. This cannot be undone.`,
                        "Delete",
                        true,
                      );
                      if (ok) {
                        deleteProject(data, p.id);
                        save();
                        if (archivedProjects(data).length === 0) go({ name: "home" });
                        else refresh();
                      }
                    },
                  },
                  "Delete…",
                ),
              ),
            ),
          ),
        ),
  );
}
