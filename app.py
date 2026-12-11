# import the tools for the server, html page and incoming requests
from flask import Flask, render_template, request

# create the web application
app = Flask(__name__)

# each string is one row: . is path, # is hedge, K is key and E is exit
BOARD = [".#.E",
         "...#",
         "..#K",
         "...."]

BOARD_2 = [".....K",
           ".#####",
           ".....#",
           "####.#",
           "E.#..#",
           "....##"]

BOARD_3 = [".....#..E",
           "##.....##",
           "...#####K",
           "........."]

BOARD_4 = ["K..G...",
           "...G..E",
           "...####",
           "...#S..",
           "......."]
BOARD_5 = ["##K##",
           "##I##",
           ".IIIE",
           ".#.##",
           "....."]
LEVELS = [1, 2, 3, 4, 5]

# these are the only movement commands the game accepts
DIRECTIONS = {"up": (-1, 0), "down": (1, 0), "left": (0, -1), "right": (0, 1)}

# save completed move counts in this text file
SCORES_FILE = "data/scores.txt"


def score_file(level):
    if level == 1:
        return SCORES_FILE
    return SCORES_FILE.replace(".txt", f"-{level}.txt")

# store active games here, using each game id as the dictionary key
runs = {}

@app.route("/")
def home():
    return render_template("index.html")


# run this function when the browser asks to start or restart a game
@app.route("/api/start", methods=["POST"])
def start():
    # read the json sent by the browser; invalid json becomes none
    data = request.get_json(silent=True)

    # the request must contain an object, such as {"level": 1}
    # reject missing json, lists and other invalid request bodies
    if not isinstance(data, dict):
        return {"error": "Send a JSON object."}, 400

    # only a whole number is accepted as the level
    if type(data.get("level")) is not int:
        return {"error": "Send an integer level."}, 400

    if data["level"] not in LEVELS:
        return {"error": "Level not found."}, 404

    # choose the map and title for the requested level
    board = BOARD
    title = "Neighborhood Walkway"

    if data["level"] == 2:
        board = BOARD_2
        title = "Community Garden"

    elif data["level"] == 3:
        board = BOARD_3
        title = "Grocery Store"

    elif data["level"] == 4:
        board = BOARD_4
        title = "Park Crossing"

    elif data["level"] == 5:
        board = BOARD_5
        title = "Ice Crossing"

    # number each new game and convert the number to text
    run_id = str(len(runs) + 1)

    # create the starting information for this game
    game = {
        "run_id": run_id,
        "level": data["level"],
        "title": title,
        "objective": "Collect the key and reopen the neighborhood walking route.",
        # copy the map so collecting a key only changes this game
        "board": board.copy(),
        # Ice Crossing starts next to the ice strip
        "player": {"row": 2 if board is BOARD_5 else len(board) - 1, "col": 0},
        # begin with no moves, no key and no win
        "moves": 0,
        "has_key": False,
        "gate_open": False,
        "has_next_level": data["level"] < LEVELS[-1],
        "completed": False,
    }
    # keep the game on the server so later moves can find it
    runs[run_id] = game

    # flask turns the dictionary into json; 201 means created
    return game, 201


# run this function when the browser asks to move the player
@app.route("/api/move", methods=["POST"])
def move():
    # read the json sent by the browser; invalid json becomes none
    data = request.get_json()
    # reject missing json, lists and other invalid request bodies
    if not isinstance(data, dict):
        return {"error": "Send a JSON object."}, 400
    # get returns none when a field is missing
    run_id = data.get("run_id")
    direction = data.get("direction")
    # a game id must be non-empty text
    if not isinstance(run_id, str) or not run_id:
        return {"error": "Send a run ID."}, 400
    # reject anything outside the four allowed directions
    if not isinstance(direction, str) or direction not in DIRECTIONS:
        return {"error": "Use up, down, left, or right."}, 400
    # stop if the server cannot find this game
    if run_id not in runs:
        return {"error": "Run not found."}, 404

    # find the saved game for this request
    game = runs[run_id]

    # calculate the next square without moving the player yet
    # rows increase going down; columns increase going right
    row_step, col_step = DIRECTIONS[direction]
    row = game["player"]["row"] + row_step
    col = game["player"]["col"] + col_step
    board = game["board"]
    # none means that no rule has blocked this move yet
    game["blocked_reason"] = None
    game["slide_distance"] = 0

    # check each rule before accepting the move
    # a finished game cannot move or save its score again
    if game["completed"]:
        game["blocked_reason"] = "completed"
    # check the map edges before looking up the destination square
    elif row < 0 or row >= len(board) or col < 0 or col >= len(board[0]):
        game["blocked_reason"] = "boundary"
    # hedges block movement
    elif board[row][col] == "#":
        game["blocked_reason"] = "wall"
    # the exit stays locked until the player has the key
    elif board[row][col] == "E" and not game["has_key"]:
        game["blocked_reason"] = "locked_exit"
    elif board[row][col] == "G" and not game["gate_open"]:
        game["blocked_reason"] = "closed_gate"
    # the park key stays locked until the player steps on the switch
    elif board[row][col] == "K" and game["level"] == 4 and not game["gate_open"]:
        game["blocked_reason"] = "switch_required"
    else:
        tile = board[row][col]
        distance = 1
        # Keep sliding in the same direction until reaching dry ground or an obstacle.
        while tile == "I":
            next_row = row + row_step
            next_col = col + col_step
            if not (0 <= next_row < len(board) and 0 <= next_col < len(board[0])):
                break
            next_tile = board[next_row][next_col]
            if next_tile == "#" or (next_tile == "E" and not game["has_key"]):
                break
            row, col = next_row, next_col
            tile = next_tile
            distance += 1
        if distance > 1:
            game["slide_distance"] = distance
        game["player"] = {"row": row, "col": col}
        game["moves"] += 1
        # collect the key and replace its square with a path
        if tile == "K":
            game["has_key"] = True
            board[row] = board[row].replace("K", ".")
        if tile == "S":
            game["gate_open"] = True
        # reaching the unlocked exit finishes the game
        if tile == "E":
            # a means append; with closes the file automatically
            with open(score_file(game["level"]), "a") as file:
                # save the number as text followed by a new line
                file.write(str(game["moves"]) + "\n")
            game["completed"] = True

    return game


# run this function when the browser asks for high scores
@app.route("/api/scores")
def scores():
    scores = []
    # read each level separately so their results are ranked fairly
    for level in LEVELS:
        moves = []
        try:
            # each line holds one finished games move count
            with open(score_file(level)) as file:
                for line in file:
                    moves.append(int(line))
        except FileNotFoundError:
            # level has no scores yet so continue with the next one
            continue

        # keep the best ten scores for this level
        moves.sort()
        for count in moves[:10]:
            scores.append({"level": level, "moves": count})
    return {"scores": scores}


# start the server
if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000)
