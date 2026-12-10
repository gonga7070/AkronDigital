import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { publicApi, setToken, errMsg } from "@/lib/api";

export const QuickEnter = ({ kind, body, onDone, testid, hint }) => {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    publicApi.get("/auth/quick-access").then(({ data }) => setEnabled(data.enabled)).catch(() => setEnabled(false));
  }, []);

  if (!enabled) return null;

  const go = async () => {
    try {
      const { data } = await publicApi.post(`/auth/quick/${kind}`, body || {});
      setToken(kind, data.token);
      onDone();
    } catch (err) {
      toast.error(errMsg(err));
    }
  };

  return (
    <>
      <Button type="button" variant="outline" onClick={go} className="w-full h-12 rounded-full mt-3" data-testid={testid}>
        Enter without password
      </Button>
      {hint && <p className="text-xs text-[var(--muted)] mt-2 text-center">{hint}</p>}
    </>
  );
};
