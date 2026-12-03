import type { Repository } from "./api";

export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  const v = n / 1024 ** i;
  return `${v >= 100 || i === 0 ? v.toFixed(0) : v.toFixed(1)} ${units[i]}`;
}

export function formatTime(ms: number | null | undefined, lang: string): string {
  if (!ms) return "—";
  return new Date(ms).toLocaleString(lang === "zh" ? "zh-CN" : "en-GB", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function relativeTime(ms: number | null | undefined, lang: string): string {
  if (!ms) return "—";
  const rtf = new Intl.RelativeTimeFormat(lang === "zh" ? "zh-CN" : "en", { numeric: "auto" });
  const diff = (ms - Date.now()) / 1000;
  const abs = Math.abs(diff);
  if (abs < 60) return rtf.format(Math.round(diff), "second");
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), "day");
  return formatTime(ms, lang);
}

/** Address users type: Docker images live under host/repo, others under the repository URL. */
export function displayUrl(repo: Repository): string {
  if (repo.format === "docker") return `${repo.registry_host}/${repo.name}/`;
  return `${repo.url}/`;
}

function suiteHint(remote: string | undefined): string {
  if (!remote) return "<suite>";
  if (remote.includes("ubuntu")) return "noble";
  if (remote.includes("debian")) return "bookworm";
  return "<suite>";
}

export interface Snippet {
  file: string;
  code: string;
}

const YUM_CONCRETE_PATH =
  /(?:^|\/)(?:os|x86_64|aarch64|noarch|s390x|ppc64le|loongarch64|riscv64|baseos|appstream|extras|crb|powertools|everything|updates?|epol|highavailability|resilientstorage|rt|nfv|sap|saphana)(?:\/|$)/i;

function yumSection(id: string, name: string, baseurl: string, opts: { enabled?: 0 | 1; gpgkey?: string; extra?: string } = {}): string {
  const lines = [
    `[${id}]`,
    `name=${name} (via Trove)`,
    `baseurl=${baseurl}`,
    `enabled=${opts.enabled ?? 1}`,
    "gpgcheck=1",
  ];
  if (opts.gpgkey) lines.push(`gpgkey=${opts.gpgkey}`);
  if (opts.extra) lines.push(opts.extra);
  return lines.join("\n");
}

function yumSnippets(repo: Repository, url: string, readAuth: boolean): Snippet[] {
  const auth = readAuth ? "username=your-user\npassword=<TOKEN>" : "";
  const repoFile = `/etc/yum.repos.d/${repo.name}.repo`;
  const remote = (repo.config.proxy?.remote_url ?? "").trim().replace(/\/+$/, "");

  if (repo.kind === "proxy" && remote) {
    const path = remote.replace(/^https?:\/\/[^/]*/, "");
    if (!YUM_CONCRETE_PATH.test(path)) {
      if (/rocky/i.test(remote)) {
        const ver = path.match(/\/(8|9|10)(?:\.\d+)?$/)?.[1];
        const prefix = ver ? "" : "$releasever/";
        const is8 = ver === "8";
        const gpgkey = is8
          ? "file:///etc/pki/rpm-gpg/RPM-GPG-KEY-rockyofficial"
          : `file:///etc/pki/rpm-gpg/RPM-GPG-KEY-Rocky-${ver ?? "9"}`;
        const crbId = is8 ? "powertools" : "crb";
        const crbDir = is8 ? "PowerTools" : "CRB";
        const header = ver ? "" : "# Rocky 8: use RPM-GPG-KEY-rockyofficial and PowerTools instead of CRB\n";
        const code =
          header +
          [
            yumSection("baseos", "Rocky Linux $releasever - BaseOS", `${url}/${prefix}BaseOS/$basearch/os/`, { gpgkey, extra: auth }),
            yumSection("appstream", "Rocky Linux $releasever - AppStream", `${url}/${prefix}AppStream/$basearch/os/`, { gpgkey, extra: auth }),
            yumSection("extras", "Rocky Linux $releasever - Extras", `${url}/${prefix}extras/$basearch/os/`, { gpgkey, extra: auth }),
            yumSection(crbId, `Rocky Linux $releasever - ${crbDir}`, `${url}/${prefix}${crbDir}/$basearch/os/`, {
              enabled: 0,
              gpgkey,
              extra: auth,
            }),
          ].join("\n\n");
        const out: Snippet[] = [{ file: repoFile, code }];
        if (!ver && !readAuth) {
          out.push({
            file: "shell",
            code: `# Or switch Rocky's built-in repo files in place (Rocky 9; use Rocky-*.repo on Rocky 8)
sed -e 's|^mirrorlist=|#mirrorlist=|g' \\
    -e 's|^#baseurl=http://dl.rockylinux.org/\\$contentdir|baseurl=${url}|g' \\
    -i.bak /etc/yum.repos.d/rocky*.repo
dnf clean all && dnf makecache`,
          });
        } else {
          out.push({ file: "shell", code: "dnf clean all && dnf makecache" });
        }
        return out;
      }
      if (/alma/i.test(remote)) {
        const ver = path.match(/\/(8|9|10)(?:\.\d+)?$/)?.[1];
        const prefix = ver ? "" : "$releasever/";
        const is8 = ver === "8";
        const gpgkey = is8
          ? "file:///etc/pki/rpm-gpg/RPM-GPG-KEY-AlmaLinux"
          : `file:///etc/pki/rpm-gpg/RPM-GPG-KEY-AlmaLinux-${ver ?? "9"}`;
        const crbId = is8 ? "powertools" : "crb";
        const crbDir = is8 ? "PowerTools" : "CRB";
        const code = [
          yumSection("baseos", "AlmaLinux $releasever - BaseOS", `${url}/${prefix}BaseOS/$basearch/os/`, { gpgkey, extra: auth }),
          yumSection("appstream", "AlmaLinux $releasever - AppStream", `${url}/${prefix}AppStream/$basearch/os/`, { gpgkey, extra: auth }),
          yumSection("extras", "AlmaLinux $releasever - Extras", `${url}/${prefix}extras/$basearch/os/`, { gpgkey, extra: auth }),
          yumSection(crbId, `AlmaLinux $releasever - ${crbDir}`, `${url}/${prefix}${crbDir}/$basearch/os/`, {
            enabled: 0,
            gpgkey,
            extra: auth,
          }),
        ].join("\n\n");
        return [
          { file: repoFile, code },
          { file: "shell", code: "dnf clean all && dnf makecache" },
        ];
      }
      if (/centos/i.test(remote)) {
        const hasStream = /\/(?:9|10)-stream$/i.test(path);
        const prefix = hasStream ? "" : "$releasever-stream/";
        const gpgkey = "file:///etc/pki/rpm-gpg/RPM-GPG-KEY-centosofficial";
        const code = [
          yumSection("baseos", "CentOS Stream $releasever - BaseOS", `${url}/${prefix}BaseOS/$basearch/os/`, { gpgkey, extra: auth }),
          yumSection("appstream", "CentOS Stream $releasever - AppStream", `${url}/${prefix}AppStream/$basearch/os/`, { gpgkey, extra: auth }),
          yumSection("crb", "CentOS Stream $releasever - CRB", `${url}/${prefix}CRB/$basearch/os/`, { enabled: 0, gpgkey, extra: auth }),
        ].join("\n\n");
        return [
          { file: repoFile, code },
          { file: "shell", code: "dnf clean all && dnf makecache" },
        ];
      }
      if (/epel/i.test(remote)) {
        const ver = path.match(/\/(8|9|10)(?:\.\d+)?$/)?.[1];
        const prefix = ver ? "" : "$releasever/";
        const code = yumSection("epel", "EPEL $releasever - $basearch", `${url}/${prefix}Everything/$basearch/`, {
          gpgkey: `file:///etc/pki/rpm-gpg/RPM-GPG-KEY-EPEL-${ver ?? "$releasever"}`,
          extra: auth,
        });
        return [
          { file: repoFile, code },
          { file: "shell", code: "dnf clean all && dnf makecache --repo epel" },
        ];
      }
      if (/openeuler/i.test(remote)) {
        const hasRelease = /\/openEuler-[^/]+$/i.test(path);
        const prefix = hasRelease ? "" : "openEuler-24.03-LTS/";
        const code = [
          yumSection("openeuler-os", "openEuler OS", `${url}/${prefix}OS/$basearch/`, { extra: auth }),
          yumSection("openeuler-update", "openEuler update", `${url}/${prefix}update/$basearch/`, { extra: auth }),
          yumSection("openeuler-epol", "openEuler EPOL", `${url}/${prefix}EPOL/main/$basearch/`, { extra: auth }),
        ].join("\n\n");
        return [
          { file: repoFile, code },
          { file: "shell", code: "dnf clean all && dnf makecache" },
        ];
      }
    }
  }

  const extras: string[] = [];
  if (repo.kind === "group") {
    extras.push("# merged metadata is generated by Trove and not signed upstream\nrepo_gpgcheck=0");
  }
  if (auth) extras.push(auth);
  return [
    {
      file: repoFile,
      code: yumSection(repo.name, repo.name, `${url}/`, { extra: extras.join("\n") }),
    },
    { file: "shell", code: `dnf clean all && dnf makecache --repo ${repo.name}` },
  ];
}

/**
 * Client configuration for a repository, generated from its format and type.
 * Reads need credentials only when anonymous read is switched off; publishing
 * to hosted repositories always does.
 */
export function clientSnippets(repo: Repository, anonymousRead: boolean): Snippet[] {
  const url = repo.url;
  const host = url.replace(/^https?:\/\//, "");
  const canPublish = repo.kind === "hosted" || !!repo.config.group?.writable_member;
  const readAuth = !anonymousRead || !!repo.config.private;
  switch (repo.format) {
    case "maven": {
      const servers = readAuth || canPublish;
      const out: Snippet[] = [
        {
          file: "~/.m2/settings.xml",
          code: `<settings>${
            servers
              ? `
  <servers>
    <server>
      <id>${repo.name}</id>
      <username>your-user</username>
      <password><TOKEN></password>
    </server>
  </servers>`
              : ""
          }
  <mirrors>
    <mirror>
      <id>${repo.name}</id>
      <mirrorOf>*</mirrorOf>
      <url>${url}/</url>
    </mirror>
  </mirrors>
</settings>`,
        },
      ];
      if (canPublish) {
        const tag = repo.config.version_policy === "snapshot" ? "snapshotRepository" : "repository";
        out.push({
          file: "pom.xml",
          code: `<distributionManagement>
  <${tag}>
    <id>${repo.name}</id>
    <url>${url}/</url>
  </${tag}>
</distributionManagement>`,
        });
      }
      out.push({
        file: "build.gradle.kts",
        code: readAuth
          ? `repositories {
    maven {
        url = uri("${url}/")
        credentials { username = "your-user"; password = "<TOKEN>" }
    }
}`
          : `repositories {
    maven { url = uri("${url}/") }
}`,
      });
      return out;
    }
    case "npm":
      if (canPublish)
        return [
          { file: ".npmrc", code: `@your-scope:registry=${url}/\n//${host}/:_authToken=<TOKEN>` },
          { file: "shell", code: `npm publish --registry ${url}/` },
        ];
      return [
        { file: ".npmrc", code: readAuth ? `registry=${url}/\n//${host}/:_authToken=<TOKEN>` : `registry=${url}/` },
        { file: "shell", code: `npm config set registry ${url}/\npnpm config set registry ${url}/\nyarn config set npmRegistryServer ${url}/` },
        {
          file: "~/.dsh/profiles/<profile>/.npmrc",
          code: `# DeepSeek Harness installs npm plugins with pnpm inside the profile
registry=${url}/${readAuth ? `\n//${host}/:_authToken=<TOKEN>` : ""}`,
        },
      ];
    case "pypi": {
      const index = readAuth
        ? `${url.replace("://", "://your-user:<TOKEN>@")}/simple/`
        : `${url}/simple/`;
      const install: Snippet[] = [
        { file: "pip.conf", code: `[global]\nindex-url = ${index}${url.startsWith("http://") ? `\ntrusted-host = ${host.split("/")[0]}` : ""}` },
        { file: "shell", code: `pip install --index-url ${index} requests\nuv pip install --index-url ${index} requests` },
      ];
      if (!canPublish) return install;
      return [
        {
          file: "~/.pypirc",
          code: `[distutils]
index-servers = ${repo.name}

[${repo.name}]
repository = ${url}/
username = __token__
password = <TOKEN>`,
        },
        { file: "shell", code: `twine upload --repository ${repo.name} dist/*` },
        ...install,
      ];
    }
    case "cargo": {
      const index = `sparse+${url}/index/`;
      const out: Snippet[] = [
        {
          file: ".cargo/config.toml",
          code:
            repo.kind === "hosted"
              ? `[registries.${repo.name}]
index = "${index}"`
              : `[registries.${repo.name}]
index = "${index}"

# Send every crates.io download through Trove
[source.crates-io]
replace-with = "${repo.name}"

[source.${repo.name}]
registry = "${index}"`,
        },
      ];
      if (canPublish || readAuth) out.push({ file: "shell", code: `cargo login --registry ${repo.name} <TOKEN>` });
      if (canPublish) out.push({ file: "shell", code: `cargo publish --registry ${repo.name}` });
      return out;
    }
    case "go": {
      const hostname = host.split("/")[0].split(":")[0];
      const out: Snippet[] = [
        {
          file: "shell",
          code: `go env -w GOPROXY=${url}/
# go.sum is verified against sum.golang.org through Trove as well
go env -w GOSUMDB=sum.golang.org
# modules on your own Git server skip the proxy and the checksum database
go env -w GOPRIVATE=git.example.com`,
        },
      ];
      if (readAuth) out.push({ file: "~/.netrc", code: `machine ${hostname}\n  login your-user\n  password <TOKEN>` });
      out.push({ file: "Dockerfile / CI", code: `ENV GOPROXY=${url}/ GOSUMDB=sum.golang.org` });
      return out;
    }
    case "docker": {
      const origin = url.replace(/\/repository\/.*$/, "");
      const registry = origin.replace(/^https?:\/\//, "");
      const isHub = (repo.config.proxy?.remote_url ?? "").includes("docker.io") || repo.kind === "group";
      const image = isHub ? "library/nginx:1.27" : "<image>:<tag>";
      return [
        { file: "shell", code: `${readAuth ? `docker login ${registry}\n` : ""}docker pull ${registry}/${repo.name}/${image}` },
        {
          file: "/etc/containerd/certs.d/docker.io/hosts.toml",
          code: `server = "https://registry-1.docker.io"

[host."${origin}/v2/${repo.name}"]
  capabilities = ["pull", "resolve"]
  override_path = true`,
        },
        {
          file: "/etc/docker/daemon.json",
          code: `{
  "registry-mirrors": ["${origin}"]${origin.startsWith("http://") ? `,\n  "insecure-registries": ["${registry}"]` : ""}
}`,
        },
        { file: "deployment.yaml", code: `image: ${registry}/${repo.name}/${image}` },
      ];
    }
    case "apt": {
      const base = readAuth ? `${url.replace("://", "://your-user:<TOKEN>@")}` : url;
      return [
        { file: "/etc/apt/sources.list.d/trove.list", code: `deb ${base}/ ${suiteHint(repo.config.proxy?.remote_url)} main` },
        {
          file: "/etc/apt/sources.list.d/trove.sources",
          code: `Types: deb
URIs: ${base}/
Suites: ${suiteHint(repo.config.proxy?.remote_url)}
Components: main
Signed-By: /usr/share/keyrings/<distribution>-archive-keyring.gpg`,
        },
      ];
    }
    case "yum":
      return yumSnippets(repo, url, readAuth);
    case "git": {
      const auth = readAuth ? url.replace("://", "://your-user:<TOKEN>@") : url;
      const remote = (repo.config.proxy?.remote_url ?? "https://github.com/").replace(/\/?$/, "/");
      return [
        {
          file: "shell",
          code: `# Send every ${remote} clone through Trove (git, pnpm/npm "github:" deps, plugin installers)
git config --global url."${auth}/".insteadOf "${remote}"
git clone ${remote}owner/repo.git`,
        },
        {
          file: "DeepSeek Harness",
          code: `# GitHub-hosted plugin (uses the insteadOf rule above)
dsh plugin --profile web add github:owner/repo
# or explicitly, without the global rule
dsh plugin --profile web add git+${auth}/owner/repo.git`,
        },
        {
          file: "Claude Code",
          code: `/plugin marketplace add ${auth}/owner/marketplace.git`,
        },
        {
          file: "shell",
          code: `# Source archive and single files, served from the mirror
curl -LO ${url}/owner/repo/archive/v1.0.0.tar.gz
curl ${url}/owner/repo/raw/main/.claude-plugin/marketplace.json`,
        },
      ];
    }
    case "skills": {
      const auth = readAuth ? " -u your-user:<TOKEN>" : "";
      return [
        {
          file: "shell",
          code: `# ClawHub-compatible CLIs
export CLAWHUB_REGISTRY=${url}
clawhub search pdf
clawhub install <slug>`,
        },
        {
          file: "shell",
          code: `# Plain HTTP: search, then download a skill package (zip)
curl${auth} "${url}/api/v1/search?q=pdf&limit=10"
curl${auth} -o skill.zip "${url}/api/v1/download?slug=<slug>&version=<version>"
unzip skill.zip -d ~/.claude/skills/<slug>`,
        },
      ];
    }
    case "raw":
    default: {
      const download = `curl -O ${readAuth ? "-u your-user:<TOKEN> " : ""}${url}/${canPublish ? "releases/app.tar.gz" : "path/to/file"}`;
      return [
        {
          file: "shell",
          code: canPublish ? `curl -u your-user:<TOKEN> --upload-file ./app.tar.gz ${url}/releases/app.tar.gz\n${download}` : download,
        },
      ];
    }
  }
}
