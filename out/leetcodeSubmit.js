"use strict";

const vscode = require("vscode");

const SECRET_SESSION_KEY = "tufStriver.leetcodeSession";
const SECRET_CSRF_KEY = "tufStriver.leetcodeCsrf";

const LEETCODE_LANG_MAP = {
  cpp: "cpp",
  java: "java",
  python: "python3",
  javascript: "javascript",
  c: "c"
};

function parseCookieInput(rawInput) {
  const raw = String(rawInput || "").trim();
  if (!raw) return { session: "", csrf: "" };

  const sessionMatch = /(?:^|;\s*)LEETCODE_SESSION=([^;\s]+)/i.exec(raw);
  const csrfMatch = /(?:^|;\s*)csrftoken=([^;\s]+)/i.exec(raw);
  if (sessionMatch) {
    return {
      session: sessionMatch[1].trim(),
      csrf: csrfMatch ? csrfMatch[1].trim() : ""
    };
  }
  return { session: raw, csrf: "" };
}

async function fetchCsrfToken(sessionCookie) {
  const res = await fetch("https://leetcode.com/graphql", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
      Referer: "https://leetcode.com/",
      ...(sessionCookie ? { Cookie: `LEETCODE_SESSION=${sessionCookie}` } : {})
    },
    body: JSON.stringify({
      query: "query { userStatus { username isSignedIn } }"
    })
  });

  const setCookies = typeof res.headers.getSetCookie === "function"
    ? res.headers.getSetCookie()
    : [res.headers.get("set-cookie") || ""];

  let csrf = "";
  for (const header of setCookies) {
    const m = /csrftoken=([^;\s]+)/i.exec(String(header));
    if (m) {
      csrf = m[1].trim();
      break;
    }
  }

  let username = "";
  let isSignedIn = false;
  try {
    const json = await res.json();
    username = json?.data?.userStatus?.username || "";
    isSignedIn = Boolean(json?.data?.userStatus?.isSignedIn);
  } catch {
    // ignore JSON errors
  }
  return { csrf, username, isSignedIn };
}

async function getLeetCodeCredentials(secrets) {
  const session = (await secrets.get(SECRET_SESSION_KEY)) || "";
  const csrf = (await secrets.get(SECRET_CSRF_KEY)) || "";
  return { session, csrf };
}

async function signInToLeetCode(secrets) {
  const pick = await vscode.window.showQuickPick(
    [
      {
        label: "$(key) Paste LEETCODE_SESSION / Cookie Header",
        detail: "Copy LEETCODE_SESSION (or full Cookie) from DevTools -> Application -> Cookies -> https://leetcode.com",
        value: "paste"
      },
      {
        label: "$(globe) Open leetcode.com in Browser First",
        detail: "Opens https://leetcode.com so you can sign in and copy LEETCODE_SESSION",
        value: "open"
      }
    ],
    { placeHolder: "Sign in to LeetCode to enable direct Submit" }
  );
  if (!pick) return null;

  if (pick.value === "open") {
    await vscode.env.openExternal(vscode.Uri.parse("https://leetcode.com/accounts/login/"));
  }

  const rawCookie = await vscode.window.showInputBox({
    prompt: "Paste your LEETCODE_SESSION value (or full Cookie header from leetcode.com)",
    placeHolder: "eyJ0eXAiOiJKV1QiLCJhbGciOi... or LEETCODE_SESSION=...; csrftoken=...",
    password: true,
    ignoreFocusOut: true
  });
  if (!rawCookie || !rawCookie.trim()) return null;

  const parsed = parseCookieInput(rawCookie);
  if (!parsed.session) {
    vscode.window.showErrorMessage("TUF Striver: Invalid LEETCODE_SESSION cookie.");
    return null;
  }

  const statusInfo = await fetchCsrfToken(parsed.session);
  const csrf = parsed.csrf || statusInfo.csrf;
  if (!csrf) {
    const manualCsrf = await vscode.window.showInputBox({
      prompt: "Optional: paste csrftoken cookie from leetcode.com",
      ignoreFocusOut: true
    });
    if (!manualCsrf) return null;
    parsed.csrf = manualCsrf.trim();
  } else {
    parsed.csrf = csrf;
  }

  await secrets.store(SECRET_SESSION_KEY, parsed.session);
  await secrets.store(SECRET_CSRF_KEY, parsed.csrf);

  const label = statusInfo.isSignedIn && statusInfo.username
    ? `Signed in to LeetCode as ${statusInfo.username}.`
    : "Saved LeetCode session cookies.";
  vscode.window.showInformationMessage(`TUF Striver: ${label}`);
  return { session: parsed.session, csrf: parsed.csrf, username: statusInfo.username };
}

async function signOutFromLeetCode(secrets) {
  await secrets.delete(SECRET_SESSION_KEY);
  await secrets.delete(SECRET_CSRF_KEY);
  vscode.window.showInformationMessage("TUF Striver: Signed out from LeetCode.");
}

function normalizeCheckResult(submissionId, r) {
  const state = String(r?.state || "").toUpperCase();
  const statusMsg = r?.status_msg || state || "Pending";
  const statusCode = Number(r?.status_code ?? 0);
  const totalCorrect = r?.total_correct ?? null;
  const totalTestcases = r?.total_testcases ?? null;
  return {
    submissionId: String(submissionId),
    state,
    statusCode,
    statusMsg,
    accepted: statusMsg === "Accepted" || statusCode === 10,
    runSuccess: Boolean(r?.run_success),
    runtimeDisplay: r?.status_runtime || "",
    runtimePercentile: typeof r?.runtime_percentile === "number" ? Math.round(r.runtime_percentile * 10) / 10 : null,
    memoryDisplay: r?.status_memory || "",
    memoryPercentile: typeof r?.memory_percentile === "number" ? Math.round(r.memory_percentile * 10) / 10 : null,
    totalCorrect,
    totalTestcases,
    compileError: r?.full_compile_error || r?.compile_error || "",
    runtimeError: r?.full_runtime_error || r?.runtime_error || "",
    lastTestcase: r?.last_testcase || "",
    expectedOutput: r?.expected_output || "",
    codeOutput: r?.code_output || "",
    url: `https://leetcode.com/submissions/detail/${submissionId}/`
  };
}

async function submitSolutionToLeetCode({ slug, questionId, language, code, secrets, fetchImpl = fetch, sleepImpl }) {
  const lcLang = LEETCODE_LANG_MAP[language] || "cpp";
  const creds = await getLeetCodeCredentials(secrets);
  if (!creds.session || !creds.csrf) {
    const err = new Error("LeetCode authentication required.");
    err.code = "AUTH_REQUIRED";
    throw err;
  }

  const submitUrl = `https://leetcode.com/problems/${encodeURIComponent(slug)}/submit/`;
  const submitRes = await fetchImpl(submitUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
      Origin: "https://leetcode.com",
      Referer: `https://leetcode.com/problems/${slug}/`,
      "x-csrftoken": creds.csrf,
      Cookie: `LEETCODE_SESSION=${creds.session}; csrftoken=${creds.csrf}`
    },
    body: JSON.stringify({
      lang: lcLang,
      question_id: String(questionId),
      typed_code: code
    })
  });

  if (submitRes.status === 401 || submitRes.status === 403) {
    const err = new Error(`LeetCode session rejected (HTTP ${submitRes.status}). Please sign in again.`);
    err.code = "AUTH_REQUIRED";
    throw err;
  }

  const rawText = await submitRes.text();
  if (!submitRes.ok) {
    throw new Error(`LeetCode submit failed (HTTP ${submitRes.status}): ${rawText.slice(0, 220)}`);
  }

  let parsedSubmit;
  try {
    parsedSubmit = JSON.parse(rawText);
  } catch {
    throw new Error(`Unexpected response from LeetCode submit: ${rawText.slice(0, 180)}`);
  }

  const submissionId = parsedSubmit.submission_id ?? parsedSubmit.submissionId;
  if (!submissionId) {
    throw new Error(parsedSubmit.error || "LeetCode did not return a submission_id.");
  }

  const wait = sleepImpl || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const checkUrl = `https://leetcode.com/submissions/detail/${encodeURIComponent(submissionId)}/check/`;

  for (let attempt = 0; attempt < 30; attempt += 1) {
    if (attempt > 0) await wait(1000);
    const checkRes = await fetchImpl(checkUrl, {
      method: "GET",
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
        Referer: `https://leetcode.com/problems/${slug}/`,
        "x-csrftoken": creds.csrf,
        Cookie: `LEETCODE_SESSION=${creds.session}; csrftoken=${creds.csrf}`
      }
    });
    if (!checkRes.ok) continue;
    const data = await checkRes.json();
    const state = String(data?.state || "").toUpperCase();
    if (state !== "PENDING" && state !== "STARTED") {
      return normalizeCheckResult(submissionId, data);
    }
  }

  return normalizeCheckResult(submissionId, { state: "PENDING", status_msg: "Submission queued on LeetCode (check link)" });
}

module.exports = {
  LEETCODE_LANG_MAP,
  parseCookieInput,
  getLeetCodeCredentials,
  signInToLeetCode,
  signOutFromLeetCode,
  submitSolutionToLeetCode,
  normalizeCheckResult
};
