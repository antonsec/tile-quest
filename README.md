# Tile Quest

Tile Quest is a browser puzzle game built for Metropolia’s Programming Project 2. Collect the key, unlock the exit, and finish each maze in as few moves as possible. The levels take players through a walkable neighborhood, a theme inspired by SDG 11 (Sustainable Cities and Communities).

## How to play

Use the arrow keys, WASD, or the on-screen arrows. Hedges block movement, and blocked moves don’t count. Choose any level from **Levels**, use **Restart** to try again, or select **Next level** after a win. **High Scores** shows the best completed runs by level.

| Level | Challenge |
| --- | --- |
| 1. Neighborhood Walkway | Learn to collect the key and unlock the exit. |
| 2. Community Garden | Follow a longer route around the hedges. |
| 3. Grocery Store | Navigate a wider maze. |
| 4. Park Crossing | Step on the switch to open both gates before collecting the key. |
| 5. Ice Crossing | Slide across the ice and plan where each move will stop. |

## Run locally

You’ll need Git, Python 3, and a web browser.

```bash
git clone https://github.com/antonsec/tile-quest.git
cd tile-quest
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python app.py
```

On Windows PowerShell, use `py -m venv .venv` to create the environment and `.venv\Scripts\Activate.ps1` to activate it.

Open [Tile Quest at localhost:5000](http://127.0.0.1:5000).

## How the code works

- `app.py` defines the maps and uses Flask to validate movement, apply tile rules, and save scores.
- `static/game.js` reads the controls, sends JSON requests, and redraws the board from Flask’s response.
- `templates/index.html` and `static/style.css` provide the screens and responsive layout.

| Method | Route | Purpose |
| --- | --- | --- |
| POST | `/api/start` | Start or restart the requested level. |
| POST | `/api/move` | Apply a direction to the current run. |
| GET | `/api/scores` | Return the ten lowest move counts per level. |

Active runs reset when Flask restarts. Completed scores are stored in local text files under `data/`.

## Team

Pierre El Hihi and Umar designed the game together. Pierre focused on the Flask backend and game rules. Umar contributed to the frontend, including the board, controls, and visual feedback.

[Pierre on GitHub](https://github.com/antonsec) · [Umar on GitHub](https://github.com/omie957)
