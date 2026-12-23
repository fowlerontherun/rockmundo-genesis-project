import { Navigate, useLocation } from "react-router-dom";
import { festivalRoutes } from "@/features/festivals/routes";

export default function Festivals() {
  const { search, hash } = useLocation();
  return <Navigate replace to={{ pathname: festivalRoutes.publicDirectory(), search, hash }} />;
}
