// find the html elements where the board and messages appear
const board = document.querySelector("#game-board");
const status = document.querySelector("#game-status");

// keep the latest game data received from the server; null means no active game
let game = null;

// remember whether a start or move request is still waiting for a response
let busy = false;

// begin with level 1 and update this when a level button is clicked
let selectedLevel = 1;
let ageConfirmed = false;

// hide every screen except the one requested
function showView(id) {
  for (const view of document.querySelectorAll("[data-view]")) {
    view.hidden = view.id !== id;
  }
  document.querySelector("#menu-btn").hidden = id === "menu-view";
  document.getElementById(id).focus();
}

// check the age in the browser without saving it
document.querySelector("#age-form").addEventListener("submit", function (event) {
  event.preventDefault();
  const age = document.querySelector("#player-age");
  if (age.valueAsNumber < 12) {
    document.querySelector("#age-message").textContent =
      "You must be at least 12 years old to play.";
    age.focus();
    return;
  }
  ageConfirmed = true;
  event.currentTarget.reset();
  showView("menu-view");
});

// return to the menu without changing the saved game
document.querySelector("#menu-btn").addEventListener("click", function () {
  showView("menu-view");
});

// send one request at a time and show errors beside the board
async function sendRequest(url, body) {
  // block more start and move requests until this one finishes
  busy = true;
  try {
    // await waits for the server; fetch sends the request to flask
    const response = await fetch(url, {
      // post sends data to start a game or request a move
      method: "POST",
      // tell flask that the request body contains json
      headers: { "Content-Type": "application/json" },
      // convert the javascript object into json text
      body: JSON.stringify(body),
    });

    // turn the json response into a javascript object
    const data = await response.json();

    // treat an unsuccessful http status as an error
    if (!response.ok) {
      throw new Error(data.error);
    }

    // store the server result and redraw the screen
    game = data;

    drawGame();
    // show feedback if the request or response fails
  } catch (error) {
    status.textContent = "Request failed. Restart the level to continue.";
    document.querySelector("#next-level-btn").hidden = true;
    document.querySelector("#final-scores-btn").hidden = true;
    // stop movement until the player starts a fresh game
    game = null;
    // this runs after both successful and failed requests
  } finally {
    busy = false;
  }
}

// display the game using the data returned by the server
function drawGame() {
  // clear the old tiles before building the updated board
  board.replaceChildren();
  // use one equal-width grid column for each square in a map row
  board.style.gridTemplateColumns = "repeat(" + game.board[0].length + ", 1fr)";
  // readable tile names for screen readers; ? chooses between two values
  const labels = {
    ".": "Path",
    "#": "Hedge",
    K: "Key",
    E: game.has_key ? "Unlocked exit" : "Locked exit",
    S: game.gate_open ? "Activated switch" : "Switch",
    G: game.gate_open ? "Open gate" : "Closed gate",
    I: "Ice",
  };

  // choose the emoji for each tile; the exit changes after key collection
  const symbols = {
    ".": "",
    "#": "🌿",
    K: "🗝",
    E: game.has_key ? "🚪" : "🔒",
    S: game.gate_open ? "✅" : "🔘",
    G: game.gate_open ? "↔" : "🚧",
    I: "❄️",
  };

  // match each map character to a tile style in the css file
  const classes = { ".": "floor", "#": "wall", K: "key", E: "exit", S: "floor", G: "exit", I: "ice" };

  // visit each map row, then each square in that row
  for (let row = 0; row < game.board.length; row++) {
    for (let col = 0; col < game.board[row].length; col++) {
      // read the map character and create its html square
      const tile = game.board[row][col];
      const square = document.createElement("div");
      // apply the tile style and show its emoji
      square.className = "tile tile--" + classes[tile];
      square.textContent = symbols[tile];
      // give the emoji a readable name for assistive technology
      square.setAttribute("role", "img");
      square.setAttribute("aria-label", labels[tile]);

      // add the unlocked exit style when the player has the key
      if ((tile === "E" && game.has_key) || (tile === "G" && game.gate_open)) {
        square.classList.add("tile--unlocked");
      }
      // draw the player on top of their current square
      if (game.player.row === row && game.player.col === col) {
        square.classList.add("tile--player");
        square.textContent = "🚶";
        square.setAttribute("aria-label", "You on " + labels[tile].toLowerCase());
      }
      // add this finished square to the visible board
      board.append(square);
    }
  }

  // update the level name, number, move count and key message
  document.querySelector("#level-title").textContent = game.title;
  document.querySelector(".level-tag").textContent = "Level " + game.level;
  document
    .querySelector("#game-view")
    .setAttribute("aria-label", "Level " + game.level);
  document.querySelector("#move-count").textContent = game.moves;
  document.querySelector("#key-status").textContent = "🗝 Key to find";

  // clear the previous win style before showing the current message
  status.className = "";
  status.textContent = "Find the key to unlock the exit.";
  document.querySelector("#switch-legend").hidden = game.level !== 4;
  document.querySelector("#gate-legend").hidden = game.level !== 4;
  document.querySelector("#ice-legend").hidden = game.level !== 5;
  if (game.level === 4) {
    status.textContent = game.gate_open
      ? "Both gates are open. Collect the key and head to the exit."
      : "Step on the switch to open both gates and reach the key.";
  }

  // show that the exit is ready once the key has been collected
  if (game.has_key) {
    document.querySelector("#key-status").textContent = "🔓 Exit unlocked";
    status.textContent = "You found the key! Head to the exit.";
  }
  if (game.level === 5) {
    if (!game.has_key) {
      status.textContent = "Slide across the ice to collect the key.";
    }
    if (game.slide_distance > 1) {
      status.textContent = "Slid " + game.slide_distance + " spaces. " + status.textContent;
    }
  }

  // translate the server’s blocked reason into a friendly message
  if (game.blocked_reason) {
    const messages = {
      wall: "A hedge blocks the way. Try another path!",
      boundary: "That is the edge of the map. Try another direction!",
      locked_exit: "Almost there! Find the key to unlock the exit.",
      closed_gate: "Step on the switch to open both gates.",
      switch_required: "Step on the switch before collecting the key.",
      completed: "Quest complete! Ready for another try?",
    };
    status.textContent = messages[game.blocked_reason];
  }

  // hide the button until player wins and another level exists
  const nextLevelButton = document.querySelector("#next-level-btn");
  nextLevelButton.hidden = !game.completed || !game.has_next_level;
  document.querySelector("#final-scores-btn").hidden = !game.completed || game.has_next_level;

  // highlight the win message and display the final move count
  if (game.completed) {
    status.className = "is-complete";
    status.textContent = !game.has_next_level
      ? "🎉 Final level complete in " + game.moves + " moves."
      : "🎉 Level complete in " + game.moves + " moves!";
  }
}

// start a fresh run of the selected level, including when restarting
function startGame() {
  if (ageConfirmed && !busy) {
    showView("game-view");
    sendRequest("/api/start", { level: selectedLevel });
  }
}

// move only while a game is active and ready
function move(direction) {
  if (game && !game.completed && !busy && !document.querySelector("#game-view").hidden) {
    // include the run id so the server updates the correct game
    sendRequest("/api/move", { run_id: game.run_id, direction: direction });
  }
}

// run startgame when play or restart is clicked
document.querySelector("#play-btn").addEventListener("click", function () {
  if (!busy) {
    selectedLevel = 1;
    startGame();
  }
});
document.querySelector("#restart-btn").addEventListener("click", startGame);

// select the level after the one the player just finished
document.querySelector("#next-level-btn").addEventListener("click", function () {
  if (!busy && game && game.completed && game.has_next_level) {
    selectedLevel = game.level + 1;
    startGame();
  }
});

// open the instructions or level selection screen
document.querySelector("#instructions-btn").addEventListener("click", function () {
  showView("instructions");
});
document.querySelector("#levels-btn").addEventListener("click", function () {
  showView("level-choices");
});

const scoreFilters = document.querySelectorAll("[data-score-level]");
const scoreStatus = document.querySelector("#scores-status");
const scoreList = document.querySelector("#scores-list");
const scoreBest = document.querySelector("#scores-best");
const scorePlay = document.querySelector("#scores-play-btn");
let scoreLevel = 1;
let savedScores = null;
let loadingScores = false;

function drawScores() {
  for (const filter of scoreFilters) {
    const selected = Number(filter.dataset.scoreLevel) === scoreLevel;
    filter.setAttribute("aria-pressed", String(selected));
    if (selected) {
      document.querySelector("#scores-level-name").textContent = filter.dataset.name;
    }
  }
  scorePlay.textContent = "Play Level " + scoreLevel;
  scoreList.replaceChildren();
  scoreList.hidden = true;
  scoreBest.hidden = true;

  if (savedScores === null) {
    scoreStatus.textContent = loadingScores
      ? "Loading scores…"
      : "Could not load scores. Reopen High Scores to try again.";
    return;
  }

  const scores = savedScores.filter(score => score.level === scoreLevel)
    .sort((first, second) => first.moves - second.moves);
  if (scores.length === 0) {
    scoreStatus.textContent = "No scores yet. Finish this level to set the first one.";
    return;
  }

  scoreStatus.textContent = scores.length + " ranked " + (scores.length === 1 ? "run" : "runs");
  scoreBest.textContent = "🏆 Best run · " + scores[0].moves + " moves";
  scoreBest.hidden = false;
  scoreList.hidden = false;

  let rank = 1;
  for (let index = 0; index < scores.length; index++) {
    const score = scores[index];
    if (index > 0 && score.moves !== scores[index - 1].moves) {
      rank = index + 1;
    }
    const item = document.createElement("li");
    const position = document.createElement("span");
    position.textContent = "#" + rank;
    const moves = document.createElement("strong");
    moves.textContent = score.moves + " moves";
    item.append(position, moves);
    scoreList.append(item);
  }
}

async function showScores(level) {
  scoreLevel = level;
  showView("scores-view");
  if (loadingScores) {
    drawScores();
    return;
  }
  savedScores = null;
  loadingScores = true;
  drawScores();
  try {
    const response = await fetch("/api/scores", { cache: "no-store" });
    if (!response.ok) {
      throw new Error("Scores unavailable");
    }
    const data = await response.json();
    savedScores = data.scores;
  } catch {
    savedScores = null;
  } finally {
    loadingScores = false;
    drawScores();
  }
}

for (const filter of scoreFilters) {
  filter.addEventListener("click", function () {
    scoreLevel = Number(filter.dataset.scoreLevel);
    drawScores();
  });
}
scorePlay.addEventListener("click", function () {
  if (!busy) {
    selectedLevel = scoreLevel;
    startGame();
  }
});
document.querySelector("#scores-btn").addEventListener("click", () => showScores(1));
document.querySelector("#final-scores-btn").addEventListener("click", () => showScores(game.level));

// translate keyboard keys into the direction words expected by the server
const directions = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  w: "up",
  s: "down",
  a: "left",
  d: "right",
};

// listen for movement keys anywhere on the page
document.addEventListener("keydown", function (event) {
  if (directions[event.key] && game && !document.querySelector("#game-view").hidden) {
    // stop arrow keys from scrolling the page during a game
    event.preventDefault();
    move(directions[event.key]);
  }
});

// connect every on-screen direction button to the same move function
for (const button of document.querySelectorAll("[data-direction]")) {
  button.addEventListener("click", function () {
    // read the direction from the button’s data-direction attribute
    move(button.dataset.direction);
  });
}

// choose a level and start it; restart also uses this selected level
for (const button of document.querySelectorAll("[data-level]")) {
  button.addEventListener("click", function () {
    if (!busy) {
      // convert the button’s data-level text to a number
      selectedLevel = Number(button.dataset.level);
      startGame();
    }
  });
}
