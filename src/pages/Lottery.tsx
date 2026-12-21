import { prizeLabel } from "@/components/lottery/prizeLabel";
import "@/components/fm/ui-v2.css";
import { uiV2Class } from "@/config/uiV2";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SummaryTab, SummaryTabsList } from "@/components/hub/SummaryTabs";
import { useSectionTab } from "@/hooks/useSectionTab";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Ticket, Trophy, History, Timer, TicketCheck } from "lucide-react";
import { FMPageScaffold } from "@/components/fm/FMPageScaffold";
import { NumberPicker } from "@/components/lottery/NumberPicker";
import { DrawResults } from "@/components/lottery/DrawResults";
import { TicketHistory } from "@/components/lottery/TicketHistory";
import {
  useCurrentDraw,
  useMyTicketsForDraw,
  useMyTickets,
  useBuyTicket,
  useDrawHistory,
  useClaimPrize,
  TICKET_COST,
  MAX_TICKETS_PER_DRAW,
} from "@/hooks/useLottery";
import { useGameData } from "@/hooks/useGameData";
import { getUtcWeekStart } from "@/utils/week";
import { useEffect, useState } from "react";

function Countdown() {
  const [timeLeft, setTimeLeft] = useState("");

  useEffect(() => {
    const update = () => {
      const now = new Date();
      const weekStart = getUtcWeekStart(now, 1);
      const nextDraw = new Date(weekStart);
      nextDraw.setUTCDate(nextDraw.getUTCDate() + 7);

      const diff = nextDraw.getTime() - now.getTime();
      if (diff <= 0) {
        setTimeLeft("Draw in progress...");
        return;
      }
      const days = Math.floor(diff / 86400000);
      const hours = Math.floor((diff % 86400000) / 3600000);
      const minutes = Math.floor((diff % 3600000) / 60000);
      const seconds = Math.floor((diff % 60000) / 1000);
      setTimeLeft(`${days}d ${hours}h ${minutes}m ${seconds}s`);
    };
    update();
    const interval = setInterval(update, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="flex items-center gap-2 text-sm">
      <Timer className="h-4 w-4 text-muted-foreground" />
      <span className="text-muted-foreground">Next draw:</span>
      <span className="font-mono font-bold text-foreground">{timeLeft}</span>
    </div>
  );
}

const PRIZE_TABLE = [
  { match: "7 + Bonus", prize: "Jackpot + 10,000 XP + 5,000 Fame" },
  { match: "7", prize: "$250,000 + 5,000 XP" },
  { match: "6 + Bonus", prize: "$50,000 + 2,000 XP" },
  { match: "6", prize: "$10,000 + 1,000 XP" },
  { match: "5 + Bonus", prize: "$5,000 + 500 XP" },
  { match: "5", prize: "$1,000 + 200 XP" },
  { match: "4", prize: "$500 + 100 XP" },
  { match: "3", prize: `Ticket refund ($${TICKET_COST})` },
];

const Lottery = () => {
  const [sectionTab, setSectionTab] = useSectionTab("play", ["play", "results", "history"]);
  const { profile } = useGameData();
  const { profileId, isLoading: profileLoading, error: profileError } = useActiveProfile();
  const { data: currentDraw, isLoading: drawLoading, isError: drawFailed, refetch: retryDraw } = useCurrentDraw();
  const { data: myDrawTickets, isLoading: ticketsLoading, isError: ticketsFailed, refetch: retryTickets } = useMyTicketsForDraw(currentDraw?.id);
  const { data: myTickets } = useMyTickets();
  const { data: drawHistory } = useDrawHistory();
  const buyTicket = useBuyTicket();
  const claimPrize = useClaimPrize();

  const verified = !!profileId && profile?.id === profileId && !profileLoading && !profileError;
  const cash = verified && typeof profile.cash === "number" ? profile.cash : null;
  const ticketCount = myDrawTickets?.length || 0;
  const maxReached = ticketCount >= MAX_TICKETS_PER_DRAW;
  const jackpotAmount = currentDraw?.jackpot_amount;

  const handleBuyTicket = (numbers: number[], bonus: number) => {
    if (!currentDraw?.id || !verified) throw new Error("Draw or character unavailable");
    return buyTicket.mutateAsync({
      drawId: currentDraw.id,
      selectedNumbers: numbers,
      bonusNumber: bonus,
    });
  };

  // Get tickets for the latest drawn draw
  const visibleTickets = verified ? (myTickets ?? []).filter(ticket => ticket.profile_id === profileId) : [];
  const drawnTickets = visibleTickets.filter(
    (t: any) => t.lottery_draws && t.lottery_draws.status !== "pending"
  );

  const latestDrawnDraw = (drawHistory || [])[0];
  const ticketsForLatestDraw = visibleTickets.filter(
    (t: any) => latestDrawnDraw && t.draw_id === latestDrawnDraw.id
  );

  return (
    <FMPageScaffold
      title="Weekly Lottery"
      subtitle="Pick 7 numbers + 1 bonus for a chance to win big!"
      backTo="/hub/world-social"
      backLabel="Back to World & Social"
      icon={Ticket}
      className={cn("max-w-3xl", uiV2Class)}
      headerActions={
        <div className="flex items-center gap-1.5">
          <Badge className="bg-primary/10 text-primary text-[10px] font-bold">
            <Trophy aria-hidden className="mr-1 h-3 w-3" /> Jackpot {jackpotAmount == null ? "—" : `$${jackpotAmount.toLocaleString()}`}
          </Badge>
          <Badge variant="outline" className="text-[10px]">
            Cash {cash == null ? "—" : `$${cash.toLocaleString()}`}
          </Badge>
        </div>
      }
    >

      <Countdown />

      <Tabs value={sectionTab} onValueChange={setSectionTab} className="space-y-3">
        <SummaryTabsList label="Lottery sections" className="grid-cols-2 lg:grid-cols-3">
          <SummaryTab tab="play" title="Play" icon={Ticket} description="Pick your numbers" />
          <SummaryTab tab="results" title="Results" icon={Trophy} description="Latest draws" />
          <SummaryTab tab="history" title="History" icon={History} description="Past draws" />
        </SummaryTabsList>

        <TabsContent value="play" className="space-y-4">
          {drawLoading || profileLoading || ticketsLoading ? (
            <Card>
              <CardContent className="py-8 text-center text-muted-foreground">Loading...</CardContent>
            </Card>
          ) : drawFailed || !currentDraw || ticketsFailed ? (
            <Card role="alert">
              <CardContent className="flex flex-wrap items-center justify-between gap-2 py-4">
                Lottery details could not be loaded.
                <Button variant="outline" onClick={() => void (drawFailed || !currentDraw ? retryDraw() : retryTickets())}>Retry</Button>
              </CardContent>
            </Card>
          ) : !verified || cash == null ? (
            <p role="status">Waiting for a verified character and balance.</p>
          ) : (
            <>
              {/* Show existing tickets */}
              {ticketCount > 0 && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">
                      Your Tickets ({ticketCount}/{MAX_TICKETS_PER_DRAW})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {(myDrawTickets || []).map((ticket: any, idx: number) => (
                      <div key={ticket.id} className="flex flex-wrap gap-1.5 items-center border rounded-lg p-2">
                        <span className="text-xs text-muted-foreground mr-1">#{idx + 1}</span>
                        {[...(ticket.selected_numbers || [])].sort((a: number, b: number) => a - b).map((n: number, i: number) => (
                          <span key={i} className="inline-flex items-center justify-center h-8 w-8 rounded-full bg-primary text-primary-foreground text-xs font-bold">
                            {n}
                          </span>
                        ))}
                        <span className="text-muted-foreground mx-1">+</span>
                        <span className="inline-flex items-center justify-center h-8 w-8 rounded-full bg-warning text-warning-foreground text-xs font-bold">
                          {ticket.bonus_number}
                        </span>
                      </div>
                    ))}
                    {!maxReached && currentDraw.status === "pending" && (
                      <p className="text-xs text-muted-foreground text-center pt-1">
                        You can buy {MAX_TICKETS_PER_DRAW - ticketCount} more ticket{MAX_TICKETS_PER_DRAW - ticketCount !== 1 ? "s" : ""} this week
                      </p>
                    )}
                  </CardContent>
                </Card>
              )}

              {currentDraw.status !== "pending" && <p role="status">Ticket sales for this draw have closed.</p>}
              {!maxReached && currentDraw.status === "pending" && (
                <>
                  {cash < TICKET_COST && (
                    <Card>
                      <CardContent className="py-4 text-center text-destructive text-sm">
                        You need at least ${TICKET_COST} to buy a ticket. Current balance: ${cash.toLocaleString()}
                      </CardContent>
                    </Card>
                  )}
                  <NumberPicker
                    key={`${profileId}:${currentDraw.id}`}
                    onSubmit={handleBuyTicket}
                    disabled={cash < TICKET_COST || buyTicket.isPending}
                    isLoading={buyTicket.isPending}
                  />
                </>
              )}

              {maxReached && (
                <Card>
                  <CardContent className="py-4 text-center text-sm text-muted-foreground">
                    You've bought the maximum {MAX_TICKETS_PER_DRAW} tickets for this draw. Good luck! 🍀
                  </CardContent>
                </Card>
              )}
            </>
          )}

          {/* Prize table */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Prize Tiers</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-1.5 text-sm">
                {PRIZE_TABLE.map(({ match, prize }) => (
                  <div key={match} className="flex justify-between py-1 border-b border-border/50 last:border-0">
                    <span className="font-medium">{match}</span>
                    <span className="text-muted-foreground">{prize}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Previous tickets from past draws */}
          {drawnTickets.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <TicketCheck className="h-4 w-4" />
                  Previous Tickets
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {drawnTickets.slice(0, 20).map((ticket: any) => {
                  const draw = ticket.lottery_draws;
                  const drawDate = draw?.draw_date ? new Date(draw.draw_date).toLocaleDateString() : "Unknown";
                  const award = prizeLabel(ticket);
                  return (
                    <div key={ticket.id} className={`border rounded-lg p-3 ${award ? 'border-primary/50 bg-primary/5' : ''}`}>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs text-muted-foreground">Draw: {drawDate}</span>
                        {award ? (
                          <Badge className="bg-primary/10 text-primary text-xs">Won {award}</Badge>
                        ) : (
                          <Badge variant="outline" className="text-xs">{ticket.matches == null ? "Awaiting result" : "No win"}</Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5 items-center">
                        {[...(ticket.selected_numbers || [])].sort((a: number, b: number) => a - b).map((n: number, i: number) => {
                          const isMatch = draw?.winning_numbers?.includes(n);
                          return (
                            <span key={i} className={`inline-flex items-center justify-center h-7 w-7 rounded-full text-xs font-bold ${
                              isMatch ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
                            }`}>
                              {n}
                            </span>
                          );
                        })}
                        <span className="text-muted-foreground mx-0.5">+</span>
                        <span className={`inline-flex items-center justify-center h-7 w-7 rounded-full text-xs font-bold ${
                          ticket.bonus_number === draw?.bonus_number ? 'bg-warning text-warning-foreground' : 'bg-muted text-muted-foreground'
                        }`}>
                          {ticket.bonus_number}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="results">
          <DrawResults
            draw={latestDrawnDraw}
            tickets={ticketsForLatestDraw}
            onClaim={(id) => claimPrize.mutate(id)}
            claimLoading={claimPrize.isPending}
          />
        </TabsContent>

        <TabsContent value="history">
          <TicketHistory draws={drawHistory || []} />
        </TabsContent>
      </Tabs>
    </FMPageScaffold>
  );
};

export default Lottery;
