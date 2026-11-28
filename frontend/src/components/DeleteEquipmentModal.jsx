import ActionDialog from "./ActionDialog";

export default function DeleteEquipmentModal({ item, deleting, error, onClose, onConfirm }) {
  return (
    <ActionDialog
      title="Delete equipment?"
      description={<>This will permanently delete <strong>{item.name} ({item.identifier})</strong>.</>}
      confirmLabel={deleting ? "Deleting…" : "Delete equipment"}
      tone="danger"
      busy={deleting}
      error={error}
      onDismiss={onClose}
      onConfirm={onConfirm}
    />
  );
}
