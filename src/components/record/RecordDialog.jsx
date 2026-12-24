import React, { useLayoutEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAr } from '../../utils/useAr';
import AppIcon from '../AppIcon';
import FloatingAssistantButton from '../FloatingAssistantButton';

export default function RecordDialog({ title, record: Record }) {
  const ref = useRef(null);
  const navigate = useNavigate();
  const { L } = useAr();
  const close = () => navigate(-1);

  useLayoutEffect(() => {
    const dialog = ref.current;
    const previousTitle = document.title;
    dialog.showModal();
    dialog.querySelector('.record-dialog-close').focus({ preventScroll: true });
    return () => {
      dialog.close();
      document.title = previousTitle;
    };
  }, []);

  return (
    <dialog ref={ref} className="record-dialog" aria-labelledby="record-dialog-title"
      onCancel={event => { event.preventDefault(); close(); }}>
      <div className="record-dialog-bar">
        <strong id="record-dialog-title">{title}</strong>
        <FloatingAssistantButton />
        <button type="button" className="btn record-dialog-close" onClick={close} aria-label={L('إغلاق', 'Close')}>
          <AppIcon name="close" size={20} />
        </button>
      </div>
      <div className="record-dialog-body">
        <Record onClose={close} />
      </div>
    </dialog>
  );
}
