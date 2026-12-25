"use client";

export default function ScrollToTop() {
  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      aria-label="Scroll back to top"
      className="btn-secondary !py-2 !px-4 !text-[13px]"
    >
      Back to top ↑
    </button>
  );
}
