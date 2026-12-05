import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Role, User } from "@/lib/types";

const state = vi.hoisted(() => ({ me: { id: "me", email: "boss@x.io", full_name: "Boss", role: "admin" } as User }));
const apiMock = vi.hoisted(() => ({ users: vi.fn(), setUserRole: vi.fn() }));

vi.mock("@/components/layout/AuthProvider", () => ({ useAuth: () => ({ user: state.me, logout: vi.fn() }) }));
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  api: apiMock,
}));

import { ApiError } from "@/lib/api";
import { UserRoles } from "@/components/settings/UserRoles";

const page = (items: User[]) => ({ items, total: items.length, page: 1, page_size: 10 });
const person = (id: string, role: Role): User => ({ id, email: `${id}@x.io`, full_name: id, role });

beforeEach(() => {
  state.me = { id: "me", email: "boss@x.io", full_name: "Boss", role: "admin" };
  apiMock.users.mockReset().mockResolvedValue(page([person("me", "admin"), person("pat", "viewer")]));
  apiMock.setUserRole.mockReset();
  vi.stubGlobal("confirm", vi.fn(() => true));
});

describe("UserRoles", () => {
  it("renders nothing for non-admins and never calls the API", () => {
    state.me = { ...state.me, role: "agent" };
    const { container } = render(<UserRoles />);
    expect(container).toBeEmptyDOMElement();
    expect(apiMock.users).not.toHaveBeenCalled();
  });

  it("disables the caller's own row", async () => {
    render(<UserRoles />);
    expect(await screen.findByLabelText("Role for me@x.io")).toBeDisabled();
    expect(screen.getByLabelText("Role for pat@x.io")).not.toBeDisabled();
  });

  it("Save calls api.setUserRole after confirmation", async () => {
    apiMock.setUserRole.mockResolvedValue(person("pat", "agent"));
    render(<UserRoles />);
    const select = await screen.findByLabelText("Role for pat@x.io");
    const save = screen.getAllByRole("button", { name: "Save" })[1];
    expect(save).toBeDisabled();
    fireEvent.change(select, { target: { value: "agent" } });
    fireEvent.click(save);
    await waitFor(() => expect(apiMock.setUserRole).toHaveBeenCalledWith("pat", "agent"));
    expect(window.confirm).toHaveBeenCalled();
  });

  it("shows a 409 message inline", async () => {
    apiMock.setUserRole.mockRejectedValue(new ApiError(409, "Cannot remove the last admin"));
    apiMock.users.mockResolvedValue(page([person("me", "admin"), person("other", "admin")]));
    render(<UserRoles />);
    const select = await screen.findByLabelText("Role for other@x.io");
    fireEvent.change(select, { target: { value: "viewer" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Save" })[1]);
    expect(await screen.findByRole("alert")).toHaveTextContent("Cannot remove the last admin");
  });
});
