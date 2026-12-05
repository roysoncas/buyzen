import { InventoryPage } from '../../inventory/InventoryPage'

// Staff Inventory Operations reuses the verified atomic InventoryPage (admin_adjust_stock RPC + ledger + RLS)
export function StaffInventoryPage() {
  return <InventoryPage />
}
