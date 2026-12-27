import { useState } from "react";
import { useToast } from "../../context/ToastContext.jsx";
import { downloadFile } from "../../lib/api.js";
import { errorMessage } from "../../lib/format.js";

const FORMATS = ["csv", "json"];

/** Downloads every student's name, ID and grades. */
export default function ExportGrades() {
  const toast = useToast();
  const [downloading, setDownloading] = useState(null);

  const download = async (format) => {
    setDownloading(format);
    try {
      await downloadFile(`/admin/export?format=${format}`);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-3 bg-brand-50 px-5 py-3.5">
      <p className="mr-auto">Download everyone&apos;s names, IDs and grades</p>
      <div className="flex gap-2.5">
        {FORMATS.map((format) => (
          <button
            key={format}
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={downloading !== null}
            onClick={() => download(format)}
          >
            {downloading === format ? "Downloading..." : `Export ${format.toUpperCase()}`}
          </button>
        ))}
      </div>
    </div>
  );
}
