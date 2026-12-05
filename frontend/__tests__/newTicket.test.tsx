import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Role, User } from "@/lib/types";

const state = vi.hoisted(() => ({ role: "agent" as Role, push: vi.fn() }));
const apiMock = vi.hoisted(() => ({ customers: vi.fn(), createTicket: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: state.push }) }));
vi.mock("@/components/layout/AuthProvider", () => ({
  useAuth: () => ({ user: { id: "u", email: "a@x.io", full_name: "A", role: state.role } as User, logout: vi.fn() }),
}));
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  api: apiMock,
}));

import NewTicketPage from "@/app/(dashboard)/tickets/new/page";

const aisha = { id: "c1", name: "Aisha", email: "aisha@acme.io", company: "Acme", plan: "pro", status: "active", timezone: "UTC", created_at: "" };

beforeEach(() => {
  state.role = "agent";
  state.push.mockReset();
  apiMock.customers.mockReset().mockResolvedValue({ items: [aisha], total: 1, page: 1, page_size: 5 });
  apiMock.createTicket.mockReset().mockResolvedValue({ ticket_number: "CD-1014" });
});

describe("New ticket page", () => {
  it("creates a ticket for the chosen customer and opens it", async () => {
    render(<NewTicketPage />);
    fireEvent.click(await screen.findByRole("button", { name: /Aisha/ }));
    fireEvent.change(screen.getByLabelText("Subject"), { target: { value: "Cannot log in" } });
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "SSO loop" } });
    fireEvent.click(screen.getByRole("button", { name: "Create ticket" }));
    await waitFor(() =>
      expect(apiMock.createTicket).toHaveBeenCalledWith({ customer_id: "c1", subject: "Cannot log in", body: "SSO loop", channel: "web" }),
    );
    await waitFor(() => expect(state.push).toHaveBeenCalledWith("/tickets/CD-1014"));
  });

  it("asks for a customer before submitting", async () => {
    render(<NewTicketPage />);
    fireEvent.change(screen.getByLabelText("Subject"), { target: { value: "x" } });
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "y" } });
    fireEvent.click(screen.getByRole("button", { name: "Create ticket" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose a customer");
    expect(apiMock.createTicket).not.toHaveBeenCalled();
  });

  it("disables the form for a viewer", () => {
    state.role = "viewer";
    render(<NewTicketPage />);
    expect(screen.getByRole("button", { name: "Create ticket" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("read-only");
  });
});
