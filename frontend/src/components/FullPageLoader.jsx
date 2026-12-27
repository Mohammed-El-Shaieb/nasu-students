import { LoaderCircle } from "lucide-react";
import Wordmark from "./Wordmark.jsx";

export default function FullPageLoader() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-white">
      <Wordmark />
      <div className="flex items-center gap-2 text-sm font-medium text-slate-500">
        <LoaderCircle size={17} className="animate-spin text-brand-600" />
        Loading...
      </div>
    </div>
  );
}
