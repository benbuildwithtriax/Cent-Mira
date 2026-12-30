import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Field, Modal, Price, Stars, StatusPill, Stepper } from "./ui";

describe("Price", () => {
  it("shows only the price when there is no discount", () => {
    render(<Price price={1850000} />);
    expect(screen.getByText("₦18,500")).toBeInTheDocument();
    expect(screen.queryByText(/Was/)).not.toBeInTheDocument();
  });

  it("announces the old and new price on sale", () => {
    const { container } = render(<Price price={3000000} compareAt={4000000} />);
    expect(container.textContent).toBe("Was ₦40,000, now ₦30,000");
  });
});

describe("Stepper", () => {
  it("steps within its bounds", async () => {
    const onChange = vi.fn();
    render(<Stepper value={1} min={1} max={2} onChange={onChange} />);
    expect(screen.getByRole("button", { name: "Decrease quantity" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: "Increase quantity" }));
    expect(onChange).toHaveBeenCalledWith(2);
  });

  it("stops at the maximum", () => {
    render(<Stepper value={2} max={2} onChange={() => {}} />);
    expect(screen.getByRole("button", { name: "Increase quantity" })).toBeDisabled();
  });
});

describe("Field", () => {
  it("links the label and the error to the input", () => {
    render(<Field label="Email" name="email" error="Enter a valid email address." />);
    const input = screen.getByLabelText(/Email/);
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Enter a valid email address.");
  });
});

describe("Stars and StatusPill", () => {
  it("describe themselves to assistive technology", () => {
    render(
      <>
        <Stars value={4.5} />
        <StatusPill status="refund_pending" />
      </>,
    );
    expect(screen.getByRole("img", { name: "4.5 out of 5 stars" })).toBeInTheDocument();
    expect(screen.getByText("refund pending")).toBeInTheDocument();
  });
});

describe("Modal", () => {
  it("is a labelled dialog that closes on Escape", async () => {
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="Size guide">
        <button type="button">Inside</button>
      </Modal>,
    );
    expect(screen.getByRole("dialog", { name: "Size guide" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
  });

  it("renders nothing while closed", () => {
    render(
      <Modal open={false} onClose={() => {}} title="Size guide">
        content
      </Modal>,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
