# Versioning & Publishing Guide

This package uses [Semantic Versioning](https://semver.org/) and is published to GitHub Packages.

## Version Format

**`MAJOR.MINOR.PATCH`** (e.g., `4.0.0`)

| Type      | When to bump                      | Example           | Meaning                                    |
| --------- | --------------------------------- | ----------------- | ------------------------------------------ |
| **PATCH** | Bug fixes, safe changes           | `4.0.0` → `4.0.1` | No breaking changes                        |
| **MINOR** | New features, backward compatible | `4.0.1` → `4.1.0` | New stuff added, existing stuff unchanged  |
| **MAJOR** | Breaking changes                  | `4.1.0` → `5.0.0` | May break existing code in parent projects |

---

## Examples of Each Version Type

### PATCH (bug fixes)

- Fix a CSS styling issue
- Fix a typo in a prop name's JSDoc
- Fix a component not rendering correctly

### MINOR (new features, backward compatible)

- Add a new v2 component (e.g., `TextField`)
- Add a new optional prop to an existing component
- Add a new hook or utility function
- Deprecate something (but keep it working)

### MAJOR (breaking changes)

- Remove a component or prop
- Rename an exported component
- Change a component's required props
- Change default behavior of a component
- Remove or rename CSS variables that parent projects depend on

---

## Automatic Publishing

Releases happen **automatically** when a PR is merged to `main`. The `release` workflow:

1. Reads the labels of the PRs merged since the last release to determine the bump type
2. Builds and tests
3. Tags the commit with a v-prefixed tag, publishes to GitHub Packages and creates the GitHub Release

The `version` in `package.json` on `main` is not updated. The released version lives in the git tags, GitHub Releases and the registry.

If a release fails, open the failed `release` run in the Actions tab and click "Re-run failed jobs". It finishes the same version on the same commit. If a newer release has gone out in the meantime, the re-run does nothing, because the newer release already includes those changes.

### Bump types

| Bump type | How to trigger                                 | Example           |
| --------- | ---------------------------------------------- | ----------------- |
| **Minor** | Merge a PR (default)                           | `4.1.0` → `4.2.0` |
| **Patch** | Add the `patch` label to the PR before merging | `4.2.0` → `4.2.1` |
| **Major** | Add the `major` label to the PR before merging | `4.9.0` → `5.0.0` |

If a release covers several PRs, the highest bump wins, and `major` wins over `patch` on one PR.

---

## How Parent Projects Receive Updates

Parent projects use semver ranges:

```json
{
  "dependencies": {
    "@weka/weka-ui-components": "^4.0.0"
  }
}
```

### What `^4.0.0` means:

| You publish | Parent gets it? | Why                            |
| ----------- | --------------- | ------------------------------ |
| `4.0.1`     | ✅ Yes (auto)   | Patch update                   |
| `4.1.0`     | ✅ Yes (auto)   | Minor update                   |
| `4.9.9`     | ✅ Yes (auto)   | Still 4.x.x                    |
| `5.0.0`     | ❌ No           | Major - requires manual update |

### Parent project commands:

```bash
# Check for available updates
yarn outdated @weka/weka-ui-components

# Update to latest within range (4.x.x)
yarn up @weka/weka-ui-components

# Update to specific version
yarn add @weka/weka-ui-components@4.2.0

# Update to new major version (when ready)
yarn add @weka/weka-ui-components@^5.0.0
```

---

## Migration from Git URLs

Parent projects currently use:

```json
"@weka/weka-ui-components": "https://github.com/weka/weka-ui-components.git#3.198.0"
```

To switch to semver:

```json
"@weka/weka-ui-components": "^4.0.0"
```

**Requirements:**

1. `.yarnrc.yml` must have GitHub Packages auth configured:
   ```yaml
   npmScopes:
     weka:
       npmRegistryServer: 'https://npm.pkg.github.com'
       npmAuthToken: '${WEKA_COMPONENTS_NPM_TOKEN}'
   ```
2. `WEKA_COMPONENTS_NPM_TOKEN` environment variable — a GitHub PAT (classic) with `read:packages` scope, SSO-authorized for the `weka` org. See `DEVELOPER_SETUP.md` for details.

---

## Development Workflow

### Testing locally (before publishing)

1. In weka-ui-components, build so that `dist/` is up to date:

   ```bash
   yarn build
   ```

2. In parent project's `package.json`, temporarily use `portal:`:

   ```json
   "@weka/weka-ui-components": "portal:/path/to/weka-ui-components"
   ```

3. Install and run:

   ```bash
   yarn install
   yarn dev
   ```

4. When done, revert `package.json` back to the version:
   ```json
   "@weka/weka-ui-components": "^4.0.0"
   ```
   Then `yarn install` again.

---

## v1 vs v2 Components

This package has two component systems:

|        | v1                                                  | v2                                                     |
| ------ | --------------------------------------------------- | ------------------------------------------------------ |
| Import | `import { Button } from '@weka/weka-ui-components'` | `import { Button } from '@weka/weka-ui-components/v2'` |
| Source | `lib/components/`                                   | `lib/v2/components/`                                   |
| Styles | Global SCSS                                         | CSS Modules                                            |
| Tests  | None                                                | Vitest                                                 |
| Status | Legacy (maintained)                                 | New (active development)                               |

Both are versioned together in the same package.
