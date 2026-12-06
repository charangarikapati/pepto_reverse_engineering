const isGitHubPages = window.location.hostname.endsWith(".github.io");
window.PEPTO_CONFIG = Object.freeze({ storage: isGitHubPages ? "browser" : "api" });
