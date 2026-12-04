import * as React from "react";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CalendarIcon } from "@/lib/icons";
import { cn } from "@/lib/utils";

/**
 * Campo de data que sempre mostra o formato brasileiro (dd/mm/aaaa), com
 * calendário em português. Substitui o <Input type="date"> nativo, que segue
 * o idioma do navegador/sistema (às vezes mm/dd/yyyy).
 *
 * Funciona como o campo antigo: recebe e devolve a data no formato
 * "aaaa-mm-dd" (texto), e o onChange recebe um objeto com e.target.value,
 * então quem usava <Input type="date" ...> só precisa trocar o nome.
 */
type DateInputProps = {
  value: string | null | undefined; // "yyyy-MM-dd" ou ""
  onChange: (e: { target: { value: string } }) => void;
  min?: string;
  max?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
};

const parse = (v?: string | null) => (v ? new Date(v.slice(0, 10) + "T00:00:00") : undefined);

export function DateInput({ value, onChange, min, max, placeholder = "dd/mm/aaaa", disabled, className, id }: DateInputProps) {
  const [open, setOpen] = React.useState(false);
  const selected = parse(value);
  const minDate = parse(min);
  const maxDate = parse(max);

  const emit = (v: string) => onChange({ target: { value: v } });

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          disabled={disabled}
          className={cn(
            "w-full h-10 justify-start px-3 text-left font-normal",
            !selected && "text-muted-foreground",
            className,
          )}
        >
          <CalendarIcon className="mr-2 h-3.5 w-3.5 shrink-0 opacity-70" />
          {selected ? format(selected, "dd/MM/yyyy") : placeholder}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={selected}
          defaultMonth={selected || minDate}
          onSelect={(d) => {
            emit(d ? format(d, "yyyy-MM-dd") : "");
            setOpen(false);
          }}
          disabled={[
            ...(minDate ? [{ before: minDate }] : []),
            ...(maxDate ? [{ after: maxDate }] : []),
          ]}
          initialFocus
          className="p-3 pointer-events-auto"
        />
        <div className="flex justify-between gap-2 border-t px-3 py-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8"
            onClick={() => { emit(format(new Date(), "yyyy-MM-dd")); setOpen(false); }}
          >
            Hoje
          </Button>
          {selected && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 text-muted-foreground"
              onClick={() => { emit(""); setOpen(false); }}
            >
              Limpar
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
