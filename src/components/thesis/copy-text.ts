import { toast } from "@/components/ui/toast";

export function copyText(text: string, what: string) {
  navigator.clipboard
    ?.writeText(text)
    .then(() => toast.success(`Đã chép ${what}`))
    .catch(() => toast.error("Không chép được"));
}
