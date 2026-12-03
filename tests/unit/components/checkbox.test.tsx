import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Checkbox } from "@/components/ui/checkbox";

function Form({
  defaultChecked,
  onCheckedChange,
}: {
  defaultChecked: boolean;
  onCheckedChange?: (checked: unknown) => void;
}) {
  return (
    <form aria-label="teste">
      <label>
        <Checkbox
          name="finance"
          defaultChecked={defaultChecked}
          onCheckedChange={onCheckedChange}
        />
        Financeiro
      </label>
    </form>
  );
}

const form = () =>
  screen.getByRole("form", { name: "teste" }) as HTMLFormElement;
const box = () => screen.getByRole("checkbox", { name: "Financeiro" });

describe("Checkbox em formulário", () => {
  it("envia o campo só quando marcado", async () => {
    render(<Form defaultChecked={false} />);
    expect(new FormData(form()).get("finance")).toBeNull();
    await userEvent.click(box());
    expect(new FormData(form()).get("finance")).toBe("on");
  });

  it("a limpeza volta ao defaultChecked atual, mostra e envia o mesmo valor, sem avisar mudança", async () => {
    const onCheckedChange = vi.fn();
    const { rerender } = render(
      <Form defaultChecked={false} onCheckedChange={onCheckedChange} />,
    );
    await userEvent.click(box());
    rerender(<Form defaultChecked onCheckedChange={onCheckedChange} />);
    form().reset();

    expect(await screen.findByRole("checkbox")).toBeChecked();
    expect(new FormData(form()).get("finance")).toBe("on");
    expect(onCheckedChange.mock.calls).toEqual([[true]]);
  });

  it("estado misto mostra um traço, não o visto de marcado", () => {
    render(
      <>
        <Checkbox aria-label="misto" checked="indeterminate" />
        <Checkbox aria-label="marcado" checked />
      </>,
    );
    const mixed = screen.getByRole("checkbox", { name: "misto" });
    expect(mixed.getAttribute("aria-checked")).toBe("mixed");
    expect(mixed.querySelector("[data-icon='mixed']")).not.toBeNull();
    expect(mixed.querySelector("[data-icon='checked']")).toBeNull();
    const checked = screen.getByRole("checkbox", { name: "marcado" });
    expect(checked.querySelector("[data-icon='checked']")).not.toBeNull();
    expect(checked.querySelector("[data-icon='mixed']")).toBeNull();
  });
});
