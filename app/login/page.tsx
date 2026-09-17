"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useT } from "@/lib/i18n";

const ERROR_KEYS: Record<string, string> = {
  denied: "auth.errorDenied",
  missing_code: "auth.errorMissing",
  bad_state: "auth.errorState",
  tenant: "auth.errorTenant",
  feishu_failed: "auth.errorFeishu",
};

function LoginCard() {
  const t = useT();
  const error = useSearchParams().get("error");
  const errorText = error ? t(ERROR_KEYS[error] ?? "auth.errorFeishu") : null;

  return (
    <div className="flex min-h-full items-center justify-center bg-cu-sidebar px-4">
      <div className="w-full max-w-[380px]">
        <div className="mb-6 flex items-center justify-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-cu-purple text-lg font-bold text-white">C</span>
          <span className="text-xl font-bold text-cu-text">CSG-PM</span>
        </div>

        <div className="rounded-xl border border-cu-border bg-cu-panel p-6 shadow-sm">
          <h1 className="mb-1 text-lg font-semibold text-cu-text">{t("auth.welcomeBack")}</h1>
          <p className="mb-5 text-[13px] text-cu-text-secondary">{t("auth.logInToWorkspace")}</p>

          {errorText && <p className="mb-3 text-[13px] text-cu-urgent">{errorText}</p>}

          <a
            href="/api/auth/feishu"
            className="flex w-full items-center justify-center gap-2 rounded-md bg-cu-purple py-2 text-[14px] font-medium text-white hover:bg-cu-purple-dark"
          >
            {t("auth.feishuLogin")}
          </a>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginCard />
    </Suspense>
  );
}
