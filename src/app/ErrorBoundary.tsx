import React, { type ErrorInfo, type PropsWithChildren } from "react";
import i18n from "@/i18n";

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<PropsWithChildren, State> {
  state: State = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {}

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-surface-950 p-6 text-center">
          <div className="max-w-md rounded-2xl border border-rose-500/30 bg-surface-900 p-6">
            <h1 className="text-lg font-bold text-white">{i18n.t("app.errorTitle")}</h1>
            <p className="mt-2 font-mono text-xs text-rose-300">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              {i18n.t("app.errorReload")}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}