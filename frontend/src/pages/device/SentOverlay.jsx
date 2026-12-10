import { Check } from "lucide-react";

export const SentOverlay = ({ brand }) => (
  <div className="fixed inset-0 z-[60] grid place-items-center bg-[#faf8f3]/95 backdrop-blur-md" data-testid="request-sent-overlay">
    <div className="text-center">
      <div className="pop mx-auto h-28 w-28 rounded-full grid place-items-center text-white" style={{ background: brand }}>
        <Check className="h-14 w-14" strokeWidth={2.5} />
      </div>
      <h2 className="font-serif-d text-5xl mt-8 rise" style={{ animationDelay: "150ms" }}>Your request has been sent!</h2>
      <p className="text-lg text-[var(--muted)] mt-3 rise" style={{ animationDelay: "250ms" }}>Our team has been notified. Follow it in My requests.</p>
    </div>
  </div>
);
