// src/components/Export2SheetsButton.tsx
import * as React from "react";

export type Export2SheetsButtonProps =
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    /** Optionaler Hook, der den eigentlichen Export ausführt */
    onExport?: () => void | Promise<void>;
    /** Beschriftung des Buttons */
    label?: string;
  };

const Export2SheetsButton: React.FC<Export2SheetsButtonProps> = ({
  onExport,
  label = "Export nach Sheets",
  onClick,
  ...btnProps
}) => {
  const handleClick = async (e: React.MouseEvent<HTMLButtonElement>) => {
    // Erst den übergebenen onClick feuern (falls vorhanden)
    if (onClick) onClick(e);
    if (e.defaultPrevented) return;

    // Dann den optionalen Export-Handler
    if (onExport) await onExport();
  };

  return (
    <button type="button" {...btnProps} onClick={handleClick}>
      {label}
    </button>
  );
};

export default Export2SheetsButton;
