/** @file @brief Shared native modal help and game notifications. */

/**
 * @brief Check whether any game modal is currently open.
 * @retval true A modal is open
 * @retval false No modal is open
 */
export function helpOpen() {
  return document.querySelector('.help-dialog[open]')!==null;
}

/**
 * @brief Determine whether a pointer event occurred on the modal backdrop.
 * @param [in] dialog The active dialog
 * @param [in] event Pointer or mouse event
 * @retval true The event is outside the dialog bounds
 * @retval false The event is within the dialog
 */
function outside(dialog,event) {
  const rect=dialog.getBoundingClientRect();
  return event.target===dialog&&(event.clientX<rect.left||event.clientX>=rect.right||event.clientY<rect.top||event.clientY>=rect.bottom);
}

/**
 * @brief Connect common modal dismissal actions.
 * @param [in] dialog Target dialog
 */
function setupDismiss(dialog) {
  let backdropPress=false;
  dialog.querySelector('[data-help-close]').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('pointerdown',event=>{
    backdropPress=outside(dialog,event);
  });
  dialog.addEventListener('click',event=>{
    if (backdropPress&&outside(dialog,event)) {
      dialog.close();
    }
    backdropPress=false;
  });
}

/**
 * @brief Display a one-time result or error without changing the game state.
 * @param [in] title Notification title
 * @param [in] message Optional detail
 */
export function showGameNotice(title,message='') {
  const dialog=document.getElementById('game-notice');
  const active=document.querySelector('.help-dialog[open]');
  if (active) {
    active.addEventListener('close',()=>showGameNotice(title,message),{once:true});
    return;
  }
  document.getElementById('notice-title').textContent=title;
  document.getElementById('notice-message').textContent=message;
  dialog.showModal();
}

/**
 * @brief Connect the help buttons to native dialogs and preserve keyboard focus.
 * @param [in] beforeOpen Optional callback to release active game input
 */
export function setupHelp(beforeOpen=()=>{}) {
  setupDismiss(document.getElementById('game-notice'));
  for (const button of document.querySelectorAll('[data-help]')) {
    const dialog=document.getElementById(button.getAttribute('aria-controls'));
    setupDismiss(dialog);
    button.addEventListener('click',()=>{
      if (helpOpen()) return;
      beforeOpen();
      button.focus({preventScroll:true});
      dialog.showModal();
    });
    dialog.addEventListener('close',()=>{
      button.focus({preventScroll:true});
    });
  }
}
