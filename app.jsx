// app.jsx
//
// Start-up: load the texts, open the remembered wallet file or the example data,
// then draw the app. Language and theme come from the open wallet; for the
// example they follow the browser and the system. A page which remembers no project
// opens the "Project" window over the example, once; nothing is kept for that. A remembered
// file which is sealed asks for its password over the empty start page (Unlock.jsx).

async function boot() {
  document.body.replaceChildren(<div class="boot"><Spinner /></div>);
  try {
    await I18N.load("locales/translations.toml");
  }
  catch(e) {
    document.body.replaceChildren(<pre class="boot-error">{e.message}</pre>);
    return;
  }

  let lang = (navigator.language || I18N.DEFAULT).slice(0, 2);
  if(!(lang in I18N.languages())) lang = I18N.DEFAULT;
  // a sealed file asks for its password by one window, also the remembered one opened here, before there is an app
  Store.unlockWith((request) => {
    document.querySelector(".boot")?.replaceChildren(); // the page waits for the person now, not for a load
    return askPassword(request, lang);
  });
  let problem = null, known = null;
  try {
    // the remembered file opens by itself when the browser already lets us in
    known = await Remember.file();
    let opened = false;
    if(known) {
      try { opened = await Store.openRemembered(known); }
      catch(e) { problem = { name: known.name, error: problemText((key, vars) => I18N.t(lang, key, vars), e) }; }
    }
    if(!opened) await Store.openExample(lang);
  }
  catch(e) {
    document.body.replaceChildren(<pre class="boot-error">{e.message}</pre>);
    return;
  }

  // leaving with unsaved changes asks first
  window.addEventListener("beforeunload", (e) => {
    if(Store.unsaved()) {
      e.preventDefault();
      e.returnValue = "";
    }
  });

  mountApp({ projectWindow: !known }); // no project remembered: the example is shown, and the window to choose one
  if(problem) Alert.err(I18N.t(lang, "err_remembered", problem));
}

// the check of the browser in app.html has put a message in place of the app: a browser which lacks what the page stands on starts nothing
if(!window.FortressBlocked) boot();
