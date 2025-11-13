import React, { useState, useEffect, useCallback } from 'react';
import { X, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface RestoredWorkflowNotificationProps {
  show: boolean;
  onDismiss: () => void;
  workflowCount: number;
}

export const RestoredWorkflowNotification: React.FC<RestoredWorkflowNotificationProps> = ({
  show,
  onDismiss,
  workflowCount,
}) => {
  const [isVisible, setIsVisible] = useState(false);

  const handleDismiss = useCallback(() => {
    setIsVisible(false);
    onDismiss();
  }, [onDismiss]);

  useEffect(() => {
    if (show) {
      setIsVisible(true);
      // Auto-dismiss after 10 seconds
      const timer = setTimeout(() => {
        handleDismiss();
      }, 10000);

      return () => clearTimeout(timer);
    }
  }, [show, handleDismiss]);

  if (!isVisible) {
    return null;
  }

  return (
    <div className="fixed top-4 right-4 z-50 max-w-md">
      <div className="bg-blue-50 border-l-4 border-blue-400 p-4 rounded-md shadow-lg">
        <div className="flex">
          <div className="flex-shrink-0">
            <Info className="h-5 w-5 text-blue-400" />
          </div>
          <div className="ml-3 flex-1">
            <p className="text-sm text-blue-700">
              <strong>Workflows Restored</strong>
            </p>
            <p className="mt-1 text-xs text-blue-600">
              {workflowCount} workflow{workflowCount === 1 ? '' : 's'} restored from your previous session.
              Your work has been automatically saved.
            </p>
          </div>
          <div className="ml-4 flex-shrink-0">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleDismiss}
              className="h-6 w-6 p-0 text-blue-400 hover:text-blue-600"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};