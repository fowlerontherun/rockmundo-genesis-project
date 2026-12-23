import { getActiveProfile } from "@/services/profileService";
import { festivalReadRefresh } from "./festivalReadRefresh";
import {useMutation,useQuery,useQueryClient} from "@tanstack/react-query";
import {useRef} from "react";
import * as repository from "../data/festivalCompanyRepository";
import {useActiveProfile} from "@/hooks/useActiveProfile";
import { FestivalTicketPurchaseRetryKeys } from "./festivalTicketPurchaseRetry";
import { festivalLaunchInvalidations } from "./festivalCacheInvalidations";
export const festivalLaunchKey=(id?:string)=>["festival-launch",id] as const;
export const publicFestivalKey=(slug?:string)=>["public-festival",slug] as const;
export const festivalDirectoryKey=(filters:Record<string,unknown>={})=>["festival-directory",filters] as const;
export const festivalTicketWalletKey=["festival-ticket-wallet"] as const;
export const useFestivalLaunchPlan=(id?:string)=>useQuery({queryKey:festivalLaunchKey(id),enabled:Boolean(id),queryFn:()=>repository.getFestivalLaunchPlan(id!)});
export const usePublicFestival=(slug?:string)=>useQuery({...festivalReadRefresh,queryKey:publicFestivalKey(slug),enabled:Boolean(slug),queryFn:()=>repository.getPublicFestival(slug!),refetchInterval:60_000});
export const usePublicFestivalDirectory=(filters:Record<string,unknown>={})=>useQuery({...festivalReadRefresh,queryKey:festivalDirectoryKey(filters),queryFn:()=>repository.getPublicFestivalDirectory(filters),refetchInterval:60_000});
export const usePublicFestivalTimetable=(slug?:string)=>useQuery({...festivalReadRefresh,queryKey:["public-festival-timetable",slug],enabled:Boolean(slug),queryFn:()=>repository.getPublicFestivalTimetable(slug!)});
export const usePublicFestivalTicketProducts=(launchId?:string)=>useQuery({...festivalReadRefresh,queryKey:["public-festival-tickets",launchId],enabled:Boolean(launchId),queryFn:()=>repository.getPublicFestivalTicketProducts(launchId!)});
export const useMyFestivalTickets=(enabled=true)=>{const {profileId}=useActiveProfile();return useQuery({...festivalReadRefresh,queryKey:[...festivalTicketWalletKey,profileId],queryFn:repository.getMyFestivalTickets,enabled:enabled&&Boolean(profileId)});};
export const useFestivalPlayerTicketSalesBreakdown=(id?:string)=>useQuery({queryKey:["festival-player-sales-breakdown",id],enabled:Boolean(id),queryFn:()=>repository.getFestivalPlayerTicketSalesBreakdown(id!),refetchInterval:60_000});
export const useFestivalSalesSummary=(id?:string)=>useQuery({queryKey:["festival-sales-summary",id],enabled:Boolean(id),queryFn:()=>repository.getFestivalTicketSalesSummary(id!),refetchInterval:60_000});
export const useFestivalSalesSummaryForLaunch=(id?:string,launchId?:string)=>useQuery({queryKey:["festival-sales-summary",id,launchId],enabled:Boolean(id&&launchId),queryFn:()=>repository.getFestivalTicketSalesSummaryForLaunch(id!,launchId!),refetchInterval:60_000});
export const useFestivalPlayerTicketSalesBreakdownForLaunch=(id?:string,launchId?:string)=>useQuery({queryKey:["festival-player-sales-breakdown",id,launchId],enabled:Boolean(id&&launchId),queryFn:()=>repository.getFestivalPlayerTicketSalesBreakdownForLaunch(id!,launchId!),refetchInterval:60_000});
const useLaunchMutation=<T,>(fn:(i:T)=>Promise<unknown>)=>{
  const c=useQueryClient();
  return useMutation({
    mutationFn:fn,
    onSuccess:()=>Promise.all(festivalLaunchInvalidations.map(queryKey => c.invalidateQueries({queryKey}))),
  });
};
export const useSaveFestivalPublicProfile=()=>useLaunchMutation(repository.saveFestivalPublicProfile);export const useBeginFestivalLaunchReview=()=>useLaunchMutation(repository.beginFestivalLaunchReview);export const useLaunchFestival=()=>useLaunchMutation(repository.launchFestival);export const useOpenFestivalTicketSales=()=>useLaunchMutation(repository.openFestivalTicketSales);export const usePauseFestivalTicketSales=()=>useLaunchMutation(repository.pauseFestivalTicketSales);export const useResumeFestivalTicketSales=()=>useLaunchMutation(repository.resumeFestivalTicketSales);export const useCloseFestivalTicketSales=()=>useLaunchMutation(repository.closeFestivalTicketSales);export const useIssueFestivalComplimentaryTickets=()=>useLaunchMutation(repository.issueFestivalComplimentaryTickets);export const useCancelLaunchedFestival=()=>useLaunchMutation(repository.cancelLaunchedFestival);
export const usePurchaseFestivalTickets = () => {
  const { profileId, userId } = useActiveProfile();
  const queryClient = useQueryClient();
  const requestKeys = useRef(new FestivalTicketPurchaseRetryKeys());
  type TicketPurchaseInput = Parameters<typeof repository.purchaseFestivalTickets>[0];
  return useMutation({
    mutationFn: async (input: TicketPurchaseInput) => {
      if (!profileId) throw new Error("Select an active character before buying festival tickets.");
      if (!userId || (await getActiveProfile(userId))?.id !== profileId) {
        throw new Error("Your active character changed. Reopen the festival before buying tickets.");
      }
      const retryKey = requestKeys.current.prepare(profileId, input);
      return repository.purchaseFestivalTickets({ ...input, idempotencyKey: retryKey });
    },
    onSuccess: (_, input) => {
      requestKeys.current.confirm(input);
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["public-festival-tickets", input.festivalLaunchId] }),
        queryClient.invalidateQueries({ queryKey: ["public-festival"] }),
        queryClient.invalidateQueries({ queryKey: ["festival-directory"] }),
        queryClient.invalidateQueries({ queryKey: ["festival-sales-summary"] }),
        queryClient.invalidateQueries({ queryKey: ["festival-player-sales-breakdown"] }),
        queryClient.invalidateQueries({ queryKey: festivalTicketWalletKey }),
        queryClient.invalidateQueries({ queryKey: ["festival-player-attendance"] }),
        queryClient.invalidateQueries({ queryKey: ["festival-check-in-eligibility"] }),
        queryClient.invalidateQueries({ queryKey: ["festival-memorabilia"] }),
        queryClient.invalidateQueries({ queryKey: ["profile"] }),
        queryClient.invalidateQueries({ queryKey: ["transactions"] }),
      ]);
    },
  });
};


// Edition-specific visitor-guide editing cannot silently mutate another edition.
export const festivalVisitorGuideEditionsKey = (companyId: string) => ["festival-guide-editions", companyId] as const;
export const festivalEditionVisitorGuideKey = (companyId: string, editionId: string) =>
  ["festival-edition-visitor-guide", companyId, editionId] as const;
export const useFestivalVisitorGuideEditions = (companyId: string) =>
  useQuery({ queryKey: festivalVisitorGuideEditionsKey(companyId),
    enabled: Boolean(companyId), queryFn: () => repository.getFestivalVisitorGuideEditions(companyId) });
export const useFestivalEditionVisitorGuide = (companyId: string, editionId: string) =>
  useQuery({ queryKey: festivalEditionVisitorGuideKey(companyId, editionId),
    enabled: Boolean(companyId && editionId),
    queryFn: () => repository.getFestivalEditionVisitorGuide(companyId, editionId) });
export const useSaveFestivalEditionVisitorGuide = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: repository.saveFestivalEditionVisitorGuide,
    onSuccess: (updated, variables) => Promise.all([
      queryClient.setQueryData(festivalEditionVisitorGuideKey(variables.festivalCompanyId, variables.editionId), updated),
      queryClient.invalidateQueries({ queryKey: ["public-festival"] }),
      queryClient.invalidateQueries({ queryKey: ["festival-directory"] }),
    ]),
  });
};
