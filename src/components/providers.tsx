"use client";

import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { useAppStore } from "@/store/use-app-store";
import { getSocket } from "@/services/socket";
import { Toasts } from "@/components/toasts";

export function Providers({ children }: { children: React.ReactNode }) {
  const queryClient = useMemo(() => new QueryClient(), []);

  return (
    <QueryClientProvider client={queryClient}>
      <RealtimeBridge />
      {children}
      <Toasts />
    </QueryClientProvider>
  );
}

function RealtimeBridge() {
  const queryClient = useQueryClient();
  const pushToast = useAppStore((state) => state.pushToast);

  useEffect(() => {
    document.documentElement.classList.add("dark");
    const socket = getSocket();
    const refreshFleet = () => {
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["devices"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
    };
    const refreshAlerts = () => {
      queryClient.invalidateQueries({ queryKey: ["alerts"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    };

    socket?.on("deviceguard:alert", (payload) => pushToast(payload));
    socket?.on("new_alert", refreshAlerts);
    socket?.on("prediction_generated", refreshFleet);
    socket?.on("risk_score_updated", refreshFleet);
    socket?.on("maintenance_created", () => queryClient.invalidateQueries({ queryKey: ["maintenance"] }));
    socket?.on("device_status_changed", refreshFleet);

    return () => {
      socket?.off("deviceguard:alert");
      socket?.off("new_alert");
      socket?.off("prediction_generated");
      socket?.off("risk_score_updated");
      socket?.off("maintenance_created");
      socket?.off("device_status_changed");
    };
  }, [pushToast, queryClient]);

  return null;
}
