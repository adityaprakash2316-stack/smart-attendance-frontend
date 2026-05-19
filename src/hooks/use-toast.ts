// src/hooks/use-toast.ts
// Re-exports sonner toast for consistency
export { toast } from "sonner";

import { toast } from "sonner";

export function useToast() {
  return {
    toast,
    success: (msg: string) => toast.success(msg),
    error:   (msg: string) => toast.error(msg),
    warning: (msg: string) => toast.warning(msg),
    info:    (msg: string) => toast.info(msg),
  };
}