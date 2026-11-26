// Commit messages follow Conventional Commits: https://www.conventionalcommits.org
// Checked in CI on every push and pull request.
export default {
  extends: ["@commitlint/config-conventional"],
  rules: {
    "header-max-length": [2, "always", 72],
    "scope-enum": [
      2,
      "always",
      ["api", "auth", "authz", "projects", "tasks", "dashboard", "seed", "db", "web", "docker", "deps"],
    ],
  },
};
