import React from 'react';
import { Icon } from './ui/Icon';

interface CameraControlsProps {
  onZoomOut: () => void;
  onZoomIn: () => void;
  onReset: () => void;
}

export const CameraControls: React.FC<CameraControlsProps> = ({
  onZoomOut,
  onZoomIn,
  onReset,
}) => {
  return (
    <div className="camera-controls hud-item" role="group" aria-label="Camera controls">
      <button
        type="button"
        className="camera-controls__btn"
        aria-label="Zoom out"
        title="Zoom out"
        onClick={onZoomOut}
      >
        <Icon name="minus" size={16} />
      </button>
      <button
        type="button"
        className="camera-controls__btn"
        aria-label="Zoom in"
        title="Zoom in"
        onClick={onZoomIn}
      >
        <Icon name="plus" size={16} />
      </button>
      <button
        type="button"
        className="camera-controls__btn"
        aria-label="Reset camera view"
        title="Reset camera view"
        onClick={onReset}
      >
        <Icon name="reset" size={15} />
      </button>
    </div>
  );
};
