// "Accept online orders" in the top bar. Off: the customer app can't place delivery/takeaway
// orders here; QR table orders keep working. The server also turns it off at the
// restaurant's closing time (and back on at opening time, if closing turned it off), so the
// status is re-read every minute.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/Toaster";
import { ownerApi } from "@/api/owner.api";
import { cn } from "@/lib/utils";

const POLL_MS = 60_000;
const key = (rId) => ["owner", rId, "online-orders"];

export default function OnlineOrdersToggle({ restaurantId }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data, isLoading } = useQuery({
    queryKey: key(restaurantId),
    queryFn: () => ownerApi.getOnlineOrders(restaurantId).then((r) => r.data.data),
    enabled: !!restaurantId,
    refetchInterval: POLL_MS,
    // Keeps checking in a background tab too (owners leave the portal open behind other
    // windows), like the incoming-orders poll.
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
  });
  const mutation = useMutation({
    mutationFn: (accepting) => ownerApi.setOnlineOrders(restaurantId, accepting).then((r) => r.data.data),
    onSuccess: (next) => {
      queryClient.setQueryData(key(restaurantId), next);
      toast.success(
        next.acceptingOnlineOrders
          ? "Online orders are on. Customers can order from the app."
          : "Online orders paused. QR table orders still work.",
      );
    },
    onError: (err) => toast.error(err, "Could not change online orders. Please try again."),
  });

  if (!restaurantId) return null;
  const on = data ? data.acceptingOnlineOrders : true;
  const autoOff = Boolean(data?.onlineOrdersAutoOff);
  const hint = on
    ? "Customers can order from the app. Turns off automatically at closing time and back on at opening time."
    : autoOff
      ? "Turned off at closing time. Turns back on at opening time, or turn it on now. QR table orders still work."
      : "Paused by you. Stays off until you turn it on, even at opening time. QR table orders still work.";

  return (
    <label
      title={hint}
      className={cn(
        "inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-3 text-sm font-semibold transition-colors duration-150",
        on ? "border-ds-s100 bg-ds-s100/40 text-ds-s700" : "border-ds-e100 bg-ds-e100/50 text-ds-e700",
      )}
    >
      <span className="hidden sm:inline">Online orders</span>
      <span className="sm:hidden">Online</span>
      <span className="min-w-[24px] text-xs font-bold uppercase">{on ? "On" : "Off"}</span>
      <Switch
        checked={on}
        disabled={isLoading || mutation.isPending}
        onCheckedChange={(checked) => mutation.mutate(checked)}
        aria-label="Accept online orders"
        className="owner:data-[state=checked]:bg-ds-s700"
      />
    </label>
  );
}
