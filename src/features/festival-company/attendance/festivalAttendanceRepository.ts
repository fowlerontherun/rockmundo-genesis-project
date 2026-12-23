import { supabase } from "@/integrations/supabase/client";
import {
  parseFestivalPlayerAttendanceList,
  type FestivalPlayerAttendance,
} from "./festivalAttendance";
import {
  parseFestivalCheckInEligibilityList,
  parseFestivalCheckInResult,
  parseFestivalLeaveEarlyResult,
  parseFestivalMemorabiliaList,
  type FestivalCheckInEligibility,
  type FestivalCheckInResult,
  type FestivalLeaveEarlyResult,
  type FestivalMemorabiliaItem,
} from "./festivalAttendeeExtras";

type UntypedRpc = (
  name: string,
  args?: Record<string, unknown>,
) => Promise<{ data: unknown; error: { message?: string } | null }>;

const attendanceRpc = supabase.rpc.bind(supabase) as unknown as UntypedRpc;

export const getMyFestivalAttendance = async (): Promise<FestivalPlayerAttendance[]> => {
  // Attendance completion is handled by the scheduled DB lifecycle job.
  // Page refreshes must be read-only.
  const { data, error } = await attendanceRpc("get_my_festival_attendance");
  if (error) throw new Error(error.message || "festival_attendance_unavailable");
  return parseFestivalPlayerAttendanceList(data);
};

export const getMyFestivalCheckInEligibility = async (): Promise<FestivalCheckInEligibility[]> => {
  const { data, error } = await attendanceRpc("get_my_festival_check_in_eligibility");
  if (error) throw new Error(error.message || "festival_check_in_eligibility_unavailable");
  return parseFestivalCheckInEligibilityList(data);
};

export const getMyFestivalMemorabilia = async (): Promise<FestivalMemorabiliaItem[]> => {
  const { data, error } = await attendanceRpc("get_my_festival_memorabilia");
  if (error) throw new Error(error.message || "festival_memorabilia_unavailable");
  return parseFestivalMemorabiliaList(data);
};

export const checkInToFestival = async (attendanceId: string): Promise<FestivalCheckInResult> => {
  // The check-in RPC is authoritative. An unrelated lifecycle sync outage must not prevent it.
  const { data, error } = await attendanceRpc("check_in_to_festival", {
    p_attendance_id: attendanceId,
  });
  if (error) throw new Error(error.message || "festival_check_in_failed");
  const result = parseFestivalCheckInResult(data);
  if (result.attendanceId !== attendanceId) throw new Error("festival_attendance_mismatch");
  return result;
};

export const leaveFestivalEarly = async (attendanceId: string): Promise<FestivalLeaveEarlyResult> => {
  const { data, error } = await attendanceRpc("leave_festival_early", {
    p_attendance_id: attendanceId,
  });
  if (error) throw new Error(error.message || "festival_leave_failed");
  const result = parseFestivalLeaveEarlyResult(data);
  if (result.attendanceId !== attendanceId) throw new Error("festival_attendance_mismatch");
  return result;
};
