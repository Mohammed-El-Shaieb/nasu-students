import { useState } from "react";
import { CircleAlert, RefreshCw } from "lucide-react";
import { Spinner } from "./FormControls.jsx";
import Wordmark from "./Wordmark.jsx";
import { useAuth } from "../context/AuthContext.jsx";

export default function ConnectionError() {
  const { checkSession } = useAuth();
  const [retrying, setRetrying] = useState(false);

  const retry = async () => {
    setRetrying(true);
    await checkSession();
    setRetrying(false);
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-white px-6 py-12 text-center">
      <Wordmark />
      <div role="alert" className="mt-10 flex flex-col items-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-500">
          <CircleAlert size={22} />
        </span>
        <h1 className="mt-4 font-display text-xl font-bold tracking-tight text-navy-900">
          Couldn&apos;t connect
        </h1>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-500">
          Unable to reach the server. Check your connection and try again.
        </p>
      </div>
      <button
        type="button"
        className="btn btn-primary btn-sm mt-6"
        onClick={retry}
        disabled={retrying}
      >
        {retrying ? <Spinner size={14} /> : <RefreshCw size={14} />}
        {retrying ? "Trying again..." : "Try again"}
      </button>
    </div>
  );
}
