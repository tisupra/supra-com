import { getAllChannels } from "@/lib/channels";
import ChannelsClient from "./ChannelsClient";

export default async function ChannelsPage() {
  const channels = getAllChannels();

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Revenue Channels</h1>
        <p className="mt-1 max-w-2xl text-sm" style={{ color: "var(--text-secondary)" }}>
          Every place money comes into the restaurant — in-dining, delivery platforms, private
          events, and anything you add later. Archive a channel you no longer use instead of
          deleting it, so past history stays intact. Reorder with the arrows to control how they
          appear on the dashboard and entry form.
        </p>
      </div>
      <ChannelsClient channels={channels} />
    </div>
  );
}
