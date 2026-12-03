# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.4.3] - 2026-12-03

### Added
- YUM proxy client setup snippets now detect distribution mirror-root remote
  URLs (Rocky Linux, AlmaLinux, CentOS Stream, EPEL, openEuler) and generate
  ready-to-use multi-repository `.repo` files with `$releasever`/`$basearch`
  sub-paths (plus an in-place `sed` switch for Rocky Linux).
- YUM repository form and setup hints explain mirror-root vs single-repository
  remote URLs.

### Fixed
- "Test connection" for YUM proxies explains that HTTP 404 on root
  `repodata/repomd.xml` is expected for a mirror root (requiring sub-paths in
  client `baseurl`) and points single-repository proxies at the directory
  containing `repodata/` (e.g. `.../os/`).
- YUM proxy remote URLs strip an accidental trailing `/repodata` or
  `/repodata/repomd.xml` suffix.

## [0.4.2] - 2026-12-02

### Fixed
- Cargo sparse index is now served at both `/repository/<repo>/` (matching Nexus
  and `index.crates.io` URLs) and `/repository/<repo>/index/`, and collapses
  duplicate path slashes. Previously, clients configured without `/index/`
  received 404 for `config.json`, which Cargo reported as
  `no matching package named ... found`.
- Cargo group index lookups now return HTTP 502 instead of 404 when no member
  has the crate and a proxy member failed to reach its upstream.
- Cargo proxy remote URLs strip an accidental `sparse+` prefix, and "Test
  connection" flags HTTP 404 on `config.json` as an invalid sparse index URL.

## [0.4.1] - 2026-11-15

### Added
- Go module repositories (`go` format), proxy and group, speaking the GOPROXY
  protocol: `.info`/`.mod`/`.zip` cached forever, `@v/list`, `@latest` and
  version queries refreshed after the metadata max age. The checksum database
  is proxied under `sumdb/`, so `go` verifies `go.sum` against
  sum.golang.org through Trove. Groups merge the members' version lists. UI
  snippets for `GOPROXY`/`GOSUMDB`/`GOPRIVATE` and `.netrc`.

## [0.3.0] - 2026-11-11

### Added
- Git proxy repositories (`git` format): pull-through mirrors of GitHub,
  Gitee, GitLab or Gitea repositories over smart HTTP, refreshed with
  `git fetch` and served stale when the remote is down; source archives
  (`archive/<ref>.tar.gz`, codeload-style `tar.gz/<ref>`) and single files
  (`raw/<ref>/<path>`) from the mirror. Covers pnpm/npm `github:`
  dependencies, DeepSeek Harness plugins and Claude Code plugin marketplaces
  via `url.<trove>.insteadOf`. New `[git]` configuration section; the
  container image now includes git.
- Skills proxy repositories (`skills` format) for agent-skill marketplaces
  speaking the ClawHub HTTP API: SkillHub (skillhub.cn) and ClawHub. Pinned
  skill downloads are cached forever, searches and listings refreshed after
  the cache time, remote URLs in JSON rewritten to Trove.
- Raw proxies: optional file revalidation (`content_max_age_secs`) for
  mutable files such as marketplace indexes on a branch.
- DeepSeek Harness `.npmrc` snippet for npm repositories.
- YUM group repositories: merged repodata (primary, filelists, other,
  updateinfo, modules; comps from the first member) with package
  de-duplication, rebuilt when a member changes; gzip, xz, zstd and bzip2
  member metadata.
- `server.repository_base_url` for reverse proxies that serve repositories
  under another path (`https://mirrors.example.com/<repo>/` →
  `/repository/<repo>/`): npm tarball, PyPI and Cargo links, download URLs
  and UI snippets use it.
- HTTPS remotes use the system OpenSSL by default
  (`http_client.tls_backend = "native"`): rustls' unpadded ~270-byte
  ClientHello was reset by some firewalls while curl worked through the same
  proxy. `rustls` remains selectable. The image now includes OpenSSL.
- The UI shows non-JSON error responses (from a gateway or WAF in front of
  Trove) with their status and text instead of a JSON parse error.
- "Test connection" explains refused HTTPS tunnels: when the outbound proxy
  rejects CONNECT, Trove asks the proxy directly and shows its status line,
  identifying headers and error page, with a hint for 403/407/405/502 and
  SOCKS/TLS ports given as `http://`.
- Group deployment: a group's writable member receives uploads sent to the
  group (Maven, npm, PyPI, Cargo, Raw), so one URL serves downloads and
  publishing.
- Per-repository outbound proxy for proxy repositories: server default,
  direct, or a custom HTTP, HTTPS, SOCKS5 or SOCKS5h proxy with credentials
  and a bypass list. Docker token requests follow the same route.
- `http_client.proxy` accepts SOCKS5 URLs; new `http_client.no_proxy`.
- "Test connection" for remotes (`POST /api/v1/remote-test`), also in the
  repository form.
- Raw repositories in the web UI: upload files or whole folders with
  progress, delete files and folders.
- Private repositories ("require sign-in to read"): hidden from anonymous
  listings, search and the Docker catalog; public groups cannot contain
  them; private Cargo registries advertise `auth-required`.
- Raw content disposition (Nexus-style): attachment by default, or inline
  in a sandbox (`Content-Security-Policy: sandbox`).
- Browser-session writes to `/repository/…` require the CSRF header.
- Container build reworked for air-gapped pipelines: `Dockerfile` at the
  root, portable across Docker, Podman/Buildah and Kaniko, every base image
  and package source configurable (`BASE_REGISTRY`, `NPM_REGISTRY`,
  `CARGO_REGISTRY`, `APT_MIRROR`), cached dependency layer, OCI labels,
  default config baked in, Debian or openEuler runtime.
- `trove healthcheck` subcommand used by the image's `HEALTHCHECK`.
- Release workflow publishing a multi-arch (amd64/arm64) image to GHCR;
  CI smoke-tests the image.
- Argo Workflows + Kaniko template (`deploy/ci/argo-kaniko-build.yaml`).

### Changed
- Positioned as an internal public mirror: anonymous read stays on by default
  (now also in the production Kustomize overlay), and the generated client
  configuration omits credentials for downloads, showing tokens only for
  publishing or when anonymous read is off.

### Fixed
- The image no longer fails to start without a mounted configuration file.
- Minimum supported Rust version corrected to 1.94.

## [0.2.0] - 2026-11-09

### Added
- Docker / OCI proxy and group repositories (Registry API v2 under `/v2/`):
  pull-through cache for Docker Hub, GHCR, Quay, Harbor and other v2
  registries with automatic bearer-token negotiation, digest verification,
  tag revalidation, cross-repository layer deduplication, path-based routing
  and a default repository for `registry-mirrors`.
- APT proxy repositories (Debian, Ubuntu, Kylin, UOS) with by-hash support and
  index refresh tied to `InRelease`.
- YUM / DNF proxy repositories (openEuler, RHEL family, Fedora, EPEL) with
  repodata refresh tied to `repomd.xml`.
- Byte-range requests (resumable downloads) and `If-Modified-Since` on all
  downloads.

### Changed
- `http_client.timeout_secs` is now an idle (read) timeout so large downloads
  are not cut off.
- An asset's `updated_at` only changes when its content changes.

## [0.1.0] - 2026-11-09

### Added
- Hosted, proxy and group repositories for Maven, npm, PyPI, Cargo (sparse
  index) and raw files.
- Content-addressed blob storage on the local filesystem or S3-compatible
  stores, with deduplication and garbage collection.
- Metadata on SQLite (default) or PostgreSQL / openGauss.
- Users with viewer / deployer / admin roles, API tokens, web sessions,
  anonymous read switch, audit log.
- Web UI (React) in English and Simplified Chinese: repositories, client
  setup snippets, browsing with checksums, search, tokens, users, audit, system.
- Prometheus metrics, health and readiness endpoints, JSON logging.
- Dockerfile (amd64/arm64), docker-compose, Kustomize base and HA overlay.

[Unreleased]: https://github.com/wolfmarine2/Trove/compare/v0.4.3...HEAD
[0.4.3]: https://github.com/wolfmarine2/Trove/compare/v0.4.2...v0.4.3
[0.4.2]: https://github.com/wolfmarine2/Trove/compare/v0.4.1...v0.4.2
[0.4.1]: https://github.com/wolfmarine2/Trove/compare/v0.3.0...v0.4.1
[0.3.0]: https://github.com/wolfmarine2/Trove/releases/tag/v0.3.0
