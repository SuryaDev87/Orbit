#!/bin/bash

echo ""
echo "========================================"
echo "       ORBIT - Personal AI Assistant"
echo "========================================"
echo ""
echo "Starting Orbit..."
echo ""

cd "$(dirname "$0")"

if [ ! -d "node_modules" ]; then
    echo "First time setup - installing dependencies..."
    echo "This only happens once."
    echo ""
    npm install
    echo ""
    echo "Setup complete!"
    echo ""
fi

node dist/cli/orbit-cli.js "$@"
