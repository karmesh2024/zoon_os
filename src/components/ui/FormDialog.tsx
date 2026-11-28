// @ts-nocheck
import React from 'react';
import { CustomDialog } from '@/components/ui/custom-dialog'; import { DialogFooter } from '@/components/ui/dialog';

interface FormDialogProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode; // Ù…Ø­ØªÙˆÙ‰ Ø§Ù„Ù†Ù…ÙˆØ°Ø¬ (Ø§Ù„Ø­Ù‚ÙˆÙ„)
  footer: React.ReactNode; // Ø§Ù„Ø£Ø²Ø±Ø§Ø± Ø§Ù„Ø³ÙÙ„ÙŠØ©
  maxWidth?: string; // Allow overriding default width
  description?: string; // ÙˆØµÙ Ø§Ø®ØªÙŠØ§Ø±ÙŠ Ù„Ù„Ù†Ø§ÙØ°Ø©
}

export const FormDialog: React.FC<FormDialogProps> = ({ 
  isOpen, 
  onClose,
  title, 
  children, 
  footer, 
  maxWidth = '14rem', // ØªØ­Ø¯ÙŠØ« Ø§Ù„Ø¹Ø±Ø¶ Ù„ÙŠØªØ·Ø§Ø¨Ù‚ Ù…Ø¹ UniversalDialog
  description
}) => {
  // ØªÙ†Ø³ÙŠÙ‚ Ø§Ù„Ù…Ø­ØªÙˆÙ‰ ÙÙŠ Ø­Ø§ÙˆÙŠØ© Ù…Ø¹ Ù‡ÙˆØ§Ù…Ø´ Ø£ØµØºØ± ØªÙ†Ø§Ø³Ø¨ Ø§Ù„Ø­Ø¬Ù… Ø§Ù„Ø¬Ø¯ÙŠØ¯
  const wrappedContent = (
    <div className="space-y-2 py-1"> {/* ØªÙ‚Ù„ÙŠÙ„ Ø§Ù„ØªØ¨Ø§Ø¹Ø¯ Ø¨ÙŠÙ† Ø§Ù„Ø¹Ù†Ø§ØµØ± */}
      {children}
    </div>
  );

  return (
    <CustomDialog
      isOpen={isOpen}
      onOpenChange={(open) => !open && onClose()}
      onCancel={onClose}
      title={title}
      description={description}
      className={`sm:max-w-[${maxWidth}]`}
      footer={
        <DialogFooter>
          {footer}
        </DialogFooter>
      }
    >
      {wrappedContent}
    </CustomDialog>
  );
}; 

