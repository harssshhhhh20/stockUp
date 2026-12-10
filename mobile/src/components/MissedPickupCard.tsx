import React, { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { ReservationApi } from "../api/endpoints";
import type { PickupReport, Reservation } from "../api/types";
import { useAuth } from "../state/AuthContext";
import { Button } from "./Button";
import { Card } from "./Card";
import { Text } from "./Text";
const outcomes: Record<PickupReport,string> = {
  SHOP_UNAVAILABLE:"The shop couldn’t supply the order",
  CUSTOMER_ABSENT:"The shopper couldn’t collect",
  OTHER:"Another reason or unsure",
};
export function MissedPickupCard({ id }: {id:string}) {
  const { mode } = useAuth();
  const [detail,setDetail] = useState<Reservation | null>(null);
  const [choice,setChoice] = useState<PickupReport | null>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const load = useCallback(async()=>{
    try { setDetail(await ReservationApi.detail(id)); setError(""); }
    catch { setError("Couldn’t load the pickup report."); }
  },[id]);
  useFocusEffect(useCallback(()=>{load();},[load]));
  const own = mode === "merchant" ? detail?.merchantReport : detail?.customerReport;
  const both = detail?.merchantReport && detail?.customerReport;
  async function submit() {
    if (!choice) return;
    setBusy(true);
    try { await ReservationApi.report(id,choice); await load(); }
    catch { setError("Couldn’t submit your report. Please retry."); }
    finally { setBusy(false); }
  }
  return <Card elevated>
    <Text variant="h3">Missed pickup</Text>
    {detail && !own && <>
      <Text>What happened? An expired pickup alone does not lower the shop’s trust score.</Text>
      {(Object.keys(outcomes) as PickupReport[]).map(k=><Button key={k} label={outcomes[k]} variant={choice===k?"primary":"secondary"} onPress={()=>setChoice(k)} disabled={busy}/>)}
      <Button label="Submit my report" disabled={!choice || busy} onPress={submit}/>
    </>}
    {own && <Text>Your report · {outcomes[own]}</Text>}
    {!!own && <Text>{!both ? "Waiting for the other party’s report." : detail?.customerReport!==detail?.merchantReport ? "Reports differ. The outcome is unconfirmed." : "Both parties confirmed this outcome."}</Text>}
    {!!error && <><Text>{error}</Text><Button label="Reload report" variant="ghost" onPress={load}/></>}
  </Card>;
}
