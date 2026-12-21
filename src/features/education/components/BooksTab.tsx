import { uiV2Class } from "@/config/uiV2";
import { LearningArtwork } from "@/components/game-art/GameArtwork";
import { useMemo, useRef, useState } from "react";
import { Loader2, Lock, Search, X } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useSkillBooks } from "@/hooks/useSkillBooks";
import { useActiveProfile } from "@/hooks/useActiveProfile";
import { useBookReading } from "@/hooks/useBookReading";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/lib/supabase-types";
import { isEducationSkillVisible, useSkillTierAccess } from "../hooks/useSkillTierAccess";
import { matchesEducationSkillFocus } from "../utils/educationSkillFocus";

type SkillBook = Tables<"skill_books">;
type EnrichedSkillBook = SkillBook & { skill_display_name?: string };

export const BooksTab = () => {
  const { profileId, userId } = useActiveProfile();
  const { toast } = useToast();
  const { books, purchases, activeSession, isLoading, purchasesError, activeSessionError, retryPurchases, retryActiveSession, purchaseBookAsync, startReadingAsync, stopReading, isStoppingReading } = useSkillBooks();
  const { processAttendance, isProcessing } = useBookReading();
  const typedBooks = books as EnrichedSkillBook[] | undefined;
  const libraryQueryFailed = purchasesError || activeSessionError;
  const [selectedBook, setSelectedBook] = useState<EnrichedSkillBook | null>(null);
  const [autoRead, setAutoRead] = useState(false);
  const [bookActionPending, setBookActionPending] = useState(false);
  // Synchronous lock prevents double-click races before React updates pending state.
  const bookActionLock = useRef(false);
  const tierAccess = useSkillTierAccess(profileId, (typedBooks ?? []).map((book) => book.skill_slug));
  const accessBySkill = tierAccess.data ?? new Map<string, boolean>();
  const visibleBooks = useMemo(() => (typedBooks ?? []).filter((book) => isEducationSkillVisible(book.skill_slug, accessBySkill)), [typedBooks, accessBySkill]);
  const isBookLocked = (book: EnrichedSkillBook) =>
    !isEducationSkillVisible(book.skill_slug, accessBySkill);

  const activeBookSkill = activeSession?.skill_books?.skill_slug;
  const activeBookLocked = Boolean(
    activeBookSkill && !isEducationSkillVisible(activeBookSkill, accessBySkill)
  );

  const isPurchased = (bookId: string) => 
    !libraryQueryFailed && purchases?.some((p) => p.book_id === bookId);

  const isCompleted = (bookId: string) => {
    const purchase = purchases?.find((p) => p.book_id === bookId);
    if (!purchase) return false;
    
    const sessions = Array.isArray(purchase.player_book_reading_sessions) 
      ? purchase.player_book_reading_sessions 
      : purchase.player_book_reading_sessions 
      ? [purchase.player_book_reading_sessions] 
      : [];
    
    return sessions.some((s: any) => s?.status === "completed");
  };

  const canStartReading = () =>
    !libraryQueryFailed &&
    !activeSession &&
    selectedBook &&
    !isBookLocked(selectedBook) &&
    isPurchased(selectedBook.id) &&
    !isCompleted(selectedBook.id);

  const handlePurchase = async (book: SkillBook) => {
    if (!profileId || !userId) return;
    
    // Check if already completed
    if (isCompleted(book.id)) {
      toast({
        title: "Already Completed",
        description: "You've already read this book.",
        variant: "destructive",
      });
      setSelectedBook(null);
      return;
    }
    
    if (bookActionPending || bookActionLock.current) return;
    bookActionLock.current = true;
    setBookActionPending(true);
    try {
    await purchaseBookAsync({
      bookId: book.id,
      userId: userId,
      profileId: profileId,
      price: book.price,
    });
    setSelectedBook(null);
    } catch { /* Mutation hook displays error; retain selected book. */ }
    finally { bookActionLock.current = false; setBookActionPending(false); }
  };

  const handleStartReading = async () => {
    if (!profileId || !userId || !selectedBook) return;
    
    const purchase = purchases?.find((p) => p.book_id === selectedBook.id);
    if (!purchase) return;

    if (bookActionPending || bookActionLock.current) return;
    bookActionLock.current = true;
    setBookActionPending(true);
    try {
    await startReadingAsync({
      purchaseId: purchase.id,
      bookId: selectedBook.id,
      userId: userId,
      profileId: profileId,
      readingDays: selectedBook.base_reading_days,
      autoRead,
    });
    setSelectedBook(null);
    setAutoRead(false);
    } catch { /* Mutation hook displays error; keep reading selection. */ }
    finally { bookActionLock.current = false; setBookActionPending(false); }
  };

  // Get unique skill categories for filter
  const skillCategories = useMemo(() => {
    if (!typedBooks) return [];
    const cats = new Set<string>();
    for (const book of visibleBooks) {
      cats.add(book.skill_display_name || book.skill_slug || "Other");
    }
    return Array.from(cats).sort();
  }, [typedBooks, visibleBooks]);

  const focusedSkill = new URLSearchParams(window.location.search).get("skill");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSkill, setSelectedSkill] = useState<string>("all");

  const groupedBooks = useMemo(() => {
    if (!typedBooks) return null;
    
    let filtered = visibleBooks.filter((book) => matchesEducationSkillFocus(book.skill_slug, focusedSkill));

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      filtered = filtered.filter(b =>
        b.title.toLowerCase().includes(q) ||
        (b.author ?? "").toLowerCase().includes(q) ||
        (b.skill_display_name || b.skill_slug || "").toLowerCase().includes(q)
      );
    }

    if (selectedSkill !== "all") {
      filtered = filtered.filter(b => (b.skill_display_name || b.skill_slug || "Other") === selectedSkill);
    }

    const groups = new Map<string, EnrichedSkillBook[]>();
    for (const book of filtered) {
      const groupKey = book.skill_display_name || book.skill_slug || "Other";
      const existing = groups.get(groupKey) || [];
      existing.push(book);
      groups.set(groupKey, existing);
    }
    
    return Object.fromEntries(groups.entries());
  }, [typedBooks, visibleBooks, searchQuery, selectedSkill, focusedSkill]);

  const hasActiveFilters = searchQuery.trim() || selectedSkill !== "all";

  return (
    <>
      {libraryQueryFailed && <Card role="alert" className="mb-4"><CardContent className="p-4">Unable to load your book purchases or current reading session. Actions are unavailable until this is resolved. <Button size="sm" variant="outline" onClick={() => { void retryPurchases(); void retryActiveSession(); }}>Retry library</Button></CardContent></Card>}

    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold">Your Library</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Skill books offer daily learning. Enable automatic reading or record attendance manually to build experience
          over time until completion unlocks the skill gain.
        </p>
      </div>

      {/* Filters */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search books by title, author, or skill..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={selectedSkill} onValueChange={setSelectedSkill} disabled={Boolean(focusedSkill)}>
          <SelectTrigger className="w-full sm:w-[260px]">
            <SelectValue placeholder="Filter by skill" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Skills</SelectItem>
            {skillCategories.map((cat) => (
              <SelectItem key={cat} value={cat}>
                {cat}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {hasActiveFilters && (
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Active filters:</span>
            {searchQuery.trim() && (
              <Badge variant="secondary" className="gap-1 text-xs">
                "{searchQuery}"
                <X className="h-3 w-3 cursor-pointer" onClick={() => setSearchQuery("")} />
              </Badge>
            )}
            {selectedSkill !== "all" && (
              <Badge variant="secondary" className="gap-1 text-xs">
                {selectedSkill}
                <X className="h-3 w-3 cursor-pointer" onClick={() => setSelectedSkill("all")} />
              </Badge>
            )}
            <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => { setSearchQuery(""); setSelectedSkill("all"); }}>
              Clear all
            </Button>
          </div>
        )}
      </div>

      {(isLoading || tierAccess.isLoading) && (
        <div className="flex items-center justify-center py-12 text-muted-foreground">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading your library...
        </div>
      )}

      {!isLoading && activeSession && (
        <Card className="border-primary/20 bg-primary/5">
          <CardHeader>
            <CardTitle className="text-base">Currently Reading</CardTitle>
          </CardHeader>
          <CardContent className={uiV2Class ? "space-y-2 p-3" : "space-y-3"}>
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <p className="font-semibold">{activeSession.skill_books?.title}</p>
                <p className="text-sm text-muted-foreground">by {activeSession.skill_books?.author}</p>
              </div>
              <Badge variant="outline">
                Day {activeSession.days_read} / {activeSession.skill_books?.base_reading_days || 0}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">XP Earned: {activeSession.total_skill_xp_earned}</p>
            {activeBookLocked && (
              <div role="alert" className="space-y-2 rounded-md border border-destructive/40 bg-destructive/5 p-3">
                <p className="flex items-center gap-2 text-sm font-medium">
                  <Lock className="h-4 w-4" /> Reading paused: skill prerequisites not unlocked
                </p>
                <p className="text-xs text-muted-foreground">
                  This book cannot earn reading progress until the previous skill tier is mastered.
                  Stop this session below, then choose an unlocked book from your library.
                  Any previously recorded reading progress is retained.
                </p>
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              Need to switch books? Stop this session to keep your recorded progress, then select another book.
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => stopReading(activeSession.id)}
              disabled={isStoppingReading || isProcessing}
              className="w-full"
              size="sm"
            >
              {isStoppingReading ? "Stopping..." : "Stop Reading / Switch Book"}
            </Button>
            <Button 
              onClick={() => processAttendance()}
              disabled={isProcessing || activeBookLocked || tierAccess.isLoading}
              className="w-full"
              size="sm"
            >
              {isProcessing ? "Processing..." : activeBookLocked ? "Reading locked — switch books" : "Record Today's Reading"}
            </Button>
          </CardContent>
        </Card>
      )}

      {!isLoading && !tierAccess.isLoading && tierAccess.isError && <p role="alert" className="text-sm text-destructive">Cannot verify skill unlocks. Refresh the page to retry.</p>}
      {!isLoading && !tierAccess.isLoading && !tierAccess.isError && groupedBooks &&
        Object.entries(groupedBooks).map(([groupKey, booksInSkill]) => {
        return (
          <div key={groupKey} className="space-y-4">
            <h3 className="text-lg font-semibold">
              {groupKey}
            </h3>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {booksInSkill.map((book) => {
                const purchased = isPurchased(book.id);
                const completed = isCompleted(book.id);
                const locked = isBookLocked(book);

                return (
                  <Card
                    key={book.id}
                    className="cursor-pointer transition-all hover:border-primary/50 hover:shadow-md"
                    role={uiV2Class ? "button" : undefined}
                    tabIndex={uiV2Class ? 0 : undefined}
                    aria-label={uiV2Class ? `View book: ${book.title}` : undefined}
                    onKeyDown={uiV2Class ? event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedBook(book); } } : undefined}
                    onClick={() => setSelectedBook(book)}
                  >
                    <LearningArtwork kind="book" id={book.id} title={book.title} subject={book.skill_display_name || book.skill_slug} />
                    <CardHeader className={uiV2Class ? "p-3 pb-1" : "pb-3"}>
                      <CardTitle className="line-clamp-2 text-base leading-snug">{book.title}</CardTitle>
                      <CardDescription className="text-sm">by {book.author}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm text-muted-foreground">{book.base_reading_days} days</span>
                        <span className="font-semibold">${book.price}</span>
                      </div>
                      <Badge 
                        variant={completed ? "outline" : purchased ? "default" : "secondary"} 
                        className="w-full justify-center"
                      >
                        {completed ? "Completed Reading" : locked ? "Skill tier locked" : purchased ? "Owned" : `Requires Level ${book.required_skill_level}`}
                      </Badge>
                      {locked && (
                        <p className="flex items-center justify-center gap-1 text-xs text-muted-foreground">
                          <Lock className="h-3 w-3" />
                          Max the previous skill tier to unlock this book.
                        </p>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        );
      })}

      <Dialog open={!!selectedBook} onOpenChange={(open) => !open && setSelectedBook(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-xl">{selectedBook?.title}</DialogTitle>
            <DialogDescription>by {selectedBook?.author}</DialogDescription>
          </DialogHeader>
          <div className="space-y-6 py-4">
            <div className="space-y-2">
              <h4 className="text-sm font-semibold">Description</h4>
              <p className="text-sm leading-relaxed text-muted-foreground">{selectedBook?.description}</p>
            </div>
              <div className="space-y-3 rounded-lg border bg-muted/30 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Skill</span>
                  <Badge variant="outline">
                    {selectedBook?.skill_display_name ?? selectedBook?.skill_slug}
                  </Badge>
                </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Reading Time</span>
                <span className="text-sm font-semibold">{selectedBook?.base_reading_days} days</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Price</span>
                <span className="text-sm font-semibold">${selectedBook?.price}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Skill Gain</span>
                <span className="text-sm font-semibold">
                  {selectedBook && Math.round(Number(selectedBook.skill_percentage_gain) * 100)}%
                </span>
              </div>
            </div>
            {selectedBook && isPurchased(selectedBook.id) && canStartReading() && (
              <div className="flex items-center space-x-2 rounded-lg border bg-muted/20 p-3">
                <Switch id="auto-read" checked={autoRead} disabled={bookActionPending} onCheckedChange={setAutoRead} />
                <Label htmlFor="auto-read" className="text-sm">
                  Auto-read daily at 11 PM (hands-free progress)
                </Label>
                <p role="status" className="text-xs text-muted-foreground">
                  {autoRead ? "Automatic nightly attendance will be enabled." : "Automatic reading is off. Record attendance yourself each day in Education > Books."}
                </p>
              </div>
            )}
          </div>
          <DialogFooter className="flex-col gap-2 sm:flex-row">
            {selectedBook && isCompleted(selectedBook.id) && (
              <Badge variant="outline" className="w-full justify-center py-2">
                Completed Reading
              </Badge>
            )}
            {selectedBook && isBookLocked(selectedBook) && (
              <Badge variant="outline" className="w-full justify-center py-2">
                <Lock className="mr-1 h-3 w-3" /> Unlock the previous skill tier first
              </Badge>
            )}
            {selectedBook && !libraryQueryFailed && !isBookLocked(selectedBook) && !isPurchased(selectedBook.id) && !isCompleted(selectedBook.id) && (
              <Button disabled={bookActionPending || !!activeSession || !profileId} onClick={() => handlePurchase(selectedBook)} className="w-full sm:w-auto">
                Purchase for ${selectedBook.price}
              </Button>
            )}
            {selectedBook && isPurchased(selectedBook.id) && canStartReading() && (
              <Button disabled={bookActionPending || !!activeSession || !profileId} onClick={handleStartReading} className="w-full sm:w-auto">
                Start Reading
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  </>
  );
};