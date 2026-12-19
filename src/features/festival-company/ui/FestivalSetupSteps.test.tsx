import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FestivalSetupSteps } from "./FestivalSetupSteps";

function Wizard({ valid = true }: { valid?: boolean }) {
  const [step, setStep] = useState(0);
  return <FestivalSetupSteps step={step} onChange={setStep} canContinue={valid}><p>Content for step {step + 1}</p></FestivalSetupSteps>;
}

describe("compulsory festival setup", () => {
  it("requires Next for each step and only renders the current content", () => {
    render(<Wizard />);
    expect(screen.getByRole("button", { name: /5 Review/ })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /5 Review/ }));
    expect(screen.getByText("Content for step 1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("Content for step 2")).toBeInTheDocument();
    expect(screen.queryByText("Content for step 1")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Identity" }));
    expect(screen.getByText("Content for step 1")).toBeInTheDocument();
  });
  it("cannot proceed with invalid required fields", () => {
    render(<Wizard valid={false} />);
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    expect(screen.getByRole("button", { name: /2 When & where/ })).toBeDisabled();
  });
});