PROJECT_ROOT="$HOME/Desktop/projects/DecisionTwin-AI"

# Activate Python environment first
if [ "$VIRTUAL_ENV" != "$PROJECT_ROOT/.venv" ]; then
    source "$PROJECT_ROOT/.venv/bin/activate"
fi

# Configure isolated Node.js after Python activation
export NODE_HOME="$PROJECT_ROOT/.tools/node-v24.24.0-darwin-arm64"
export PATH="$NODE_HOME/bin:$PATH"

# Refresh shell command cache
rehash

echo "=================================="
echo "DecisionTwin AI Environment"
echo "=================================="

echo "Python: $(python --version)"
echo "Node:   $(node --version)"
echo "npm:    $(npm --version)"

echo "=================================="
echo "Python path: $(which python)"
echo "Node path:   $(which node)"
echo "npm path:    $(which npm)"
echo "=================================="
