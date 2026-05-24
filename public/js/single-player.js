class SinglePlayerMode {
    constructor(uiController) {
        this.ui = uiController;
        this.config = null;
        this.state = {
            currentLevel: 0,
            cluesFound: [],
            puzzlesSolved: [],
            coopInteractions: [],
            achievements: [],
            startTime: null,
            endTime: null,
            cooperationScore: 100,
            reasoningScore: 0,
            isPlaying: false,
            currentRole: 'detective',
            chatHistory: [],
            notebook: '',
            misledClues: []
        };
        this.timerInterval = null;
        this.remainingTime = 0;
    }
    
    async initialize() {
        this.config = await GameConfig.load();
        return this.config;
    }
    
    startSinglePlayer(role) {
        this.state.currentRole = role;
        this.state.isPlaying = true;
        this.state.startTime = Date.now();
        
        this.ui.showGameScreen();
        this.startLevel(0);
        
        this.ui.showNotification('单人测试模式已启动', 'success');
        this.updatePartnerInfo();
    }
    
    updatePartnerInfo() {
        const otherRole = this.state.currentRole === 'detective' ? 'analyst' : 'detective';
        const roleInfo = GameConfig.getRole(otherRole);
        
        document.getElementById('partner-avatar').textContent = roleInfo?.avatar || '👤';
        document.getElementById('partner-name').textContent = 'AI搭档';
        document.getElementById('partner-role').textContent = roleInfo?.name || '';
    }
    
    startLevel(levelIndex) {
        this.state.currentLevel = levelIndex;
        const level = this.config.levels[levelIndex];
        
        if (!level) {
            this.endGame();
            return;
        }
        
        this.remainingTime = level.timeLimit;
        this.startTimer();
        this.ui.renderLevel(level, this.state);
    }
    
    startTimer() {
        if (this.timerInterval) {
            clearInterval(this.timerInterval);
        }
        
        this.timerInterval = setInterval(() => {
            this.remainingTime--;
            this.ui.updateTimer(this.remainingTime);
            
            if (this.remainingTime <= 0) {
                this.timeUp();
            }
        }, 1000);
    }
    
    timeUp() {
        clearInterval(this.timerInterval);
        this.ui.showNotification('时间到！', 'warning');
        this.endGame();
    }
    
    investigateObject(objectId) {
        const level = this.config.levels[this.state.currentLevel];
        const clue = level?.clues?.find(c => c.id === objectId);
        
        if (!clue) return;
        
        if (this.state.cluesFound.includes(clue.id)) {
            this.ui.showClueDetail(clue);
            return;
        }
        
        const canDiscover = clue.discoverable === 'both' || 
                           clue.discoverable === this.state.currentRole;
        
        if (!canDiscover) {
            const otherRole = clue.discoverable === 'detective' ? '侦探' : '鉴定专家';
            this.ui.showNotification(`AI搭档发现了线索：${clue.name}`, 'info');
            this.findClue(clue.id);
            return;
        }
        
        this.findClue(clue.id);
    }
    
    findClue(clueId) {
        if (this.state.cluesFound.includes(clueId)) return;
        
        this.state.cluesFound.push(clueId);
        
        const level = this.config.levels[this.state.currentLevel];
        const clue = level?.clues?.find(c => c.id === clueId);
        
        if (clue) {
            this.ui.addClueToList(clue, true);
            this.ui.showNotification(`发现线索：${clue.name}`, 'success');
            
            if (this.state.cluesFound.length === 1) {
                this.unlockAchievement('first_clue');
            }
            
            if (clue.misleading) {
                this.state.misledClues.push(clue.id);
            }
            
            this.updateReasoningScore();
            this.checkPuzzleAvailability();
        }
    }
    
    checkPuzzleAvailability() {
        const level = this.config.levels[this.state.currentLevel];
        if (!level?.puzzles) return;
        
        level.puzzles.forEach(puzzle => {
            const hasAllClues = puzzle.requiredClues.every(
                clueId => this.state.cluesFound.includes(clueId)
            );
            
            if (hasAllClues && !this.state.puzzlesSolved.includes(puzzle.id)) {
                this.ui.showPuzzleAvailable(puzzle);
            }
        });
    }
    
    attemptPuzzle(puzzleId, solution) {
        const level = this.config.levels[this.state.currentLevel];
        const puzzle = level?.puzzles?.find(p => p.id === puzzleId);
        
        if (!puzzle) return;
        
        if (solution.toLowerCase() === puzzle.solution.toLowerCase()) {
            this.solvePuzzle(puzzleId, solution);
        } else {
            this.ui.showNotification('答案不正确，再想想...', 'warning');
        }
    }
    
    solvePuzzle(puzzleId, solution) {
        if (this.state.puzzlesSolved.includes(puzzleId)) return;
        
        this.state.puzzlesSolved.push(puzzleId);
        
        const level = this.config.levels[this.state.currentLevel];
        const puzzle = level?.puzzles?.find(p => p.id === puzzleId);
        
        if (puzzle) {
            this.ui.markPuzzleSolved(puzzle);
            this.ui.showNotification(`谜题解开：${puzzle.name}`, 'success');
            
            if (puzzle.rewardClue) {
                this.findClue(puzzle.rewardClue);
            }
            
            this.updateReasoningScore();
        }
        
        this.checkLevelComplete();
    }
    
    completeCoop(interactionId) {
        this.state.coopInteractions.push(interactionId);
        
        const level = this.config.levels[this.state.currentLevel];
        const interaction = level?.coopInteractions?.find(i => i.id === interactionId);
        
        if (interaction) {
            this.ui.showNotification(`协作完成：${interaction.name}`, 'success');
            this.state.cooperationScore = Math.min(100, this.state.cooperationScore + 5);
            this.ui.updateCooperationScore(this.state.cooperationScore);
            
            if (this.state.coopInteractions.length >= 10) {
                this.unlockAchievement('perfect_coop');
            }
        }
    }
    
    sendChatMessage(content) {
        const message = {
            playerId: 'player',
            playerName: '我',
            content: content,
            timestamp: Date.now()
        };
        
        this.state.chatHistory.push(message);
        this.ui.addChatMessage(message);
        
        setTimeout(() => {
            const responses = [
                '好的，我来检查那边的情况',
                '这个线索很重要，我们继续调查',
                '我觉得我们快接近真相了',
                '让我分析一下这个发现',
                '我们需要更多证据来支持这个推断'
            ];
            
            const aiMessage = {
                playerId: 'ai',
                playerName: 'AI搭档',
                content: responses[Math.floor(Math.random() * responses.length)],
                timestamp: Date.now()
            };
            
            this.state.chatHistory.push(aiMessage);
            this.ui.addChatMessage(aiMessage);
        }, 1000);
    }
    
    unlockAchievement(achievementId) {
        if (this.state.achievements.includes(achievementId)) return;
        
        this.state.achievements.push(achievementId);
        
        const achievement = this.config.achievements?.find(a => a.id === achievementId);
        if (achievement) {
            this.ui.showAchievementPopup(achievement);
            this.ui.addAchievementToList(achievement);
        }
    }
    
    updateReasoningScore() {
        const totalClues = this.config.levels.reduce((sum, level) => 
            sum + (level.clues?.length || 0), 0);
        const totalPuzzles = this.config.levels.reduce((sum, level) => 
            sum + (level.puzzles?.length || 0), 0);
        
        const clueScore = (this.state.cluesFound.length / totalClues) * 70;
        const puzzleScore = (this.state.puzzlesSolved.length / totalPuzzles) * 30;
        
        this.state.reasoningScore = Math.round(clueScore + puzzleScore);
        this.ui.updateCooperationScore(this.state.cooperationScore);
    }
    
    checkLevelComplete() {
        const level = this.config.levels[this.state.currentLevel];
        if (!level) return;
        
        const allPuzzlesSolved = level.puzzles?.every(
            p => this.state.puzzlesSolved.includes(p.id)
        );
        
        if (allPuzzlesSolved) {
            setTimeout(() => {
                this.progressToNextLevel();
            }, 2000);
        }
    }
    
    progressToNextLevel() {
        const nextLevel = this.state.currentLevel + 1;
        
        if (nextLevel >= this.config.levels.length) {
            this.endGame();
        } else {
            this.startLevel(nextLevel);
        }
    }
    
    endGame() {
        this.state.isPlaying = false;
        this.state.endTime = Date.now();
        
        if (this.timerInterval) {
            clearInterval(this.timerInterval);
        }
        
        const ending = this.calculateEnding();
        this.showEndingScreen(ending);
    }
    
    calculateEnding() {
        const coopScore = this.state.cooperationScore;
        const reasonScore = this.state.reasoningScore;
        
        if (coopScore >= 90 && reasonScore >= 95) {
            return 'perfect';
        } else if (coopScore >= 70 && reasonScore >= 80) {
            return 'good';
        } else if (coopScore >= 50 && reasonScore >= 60) {
            return 'normal';
        } else {
            return 'bad';
        }
    }
    
    showEndingScreen(endingId) {
        this.ui.showScreen('ending');
        
        const ending = GameConfig.getEnding(endingId);
        
        if (ending) {
            document.getElementById('ending-badge').textContent = ending.score;
            document.getElementById('ending-title').textContent = ending.name;
            document.getElementById('ending-description').textContent = ending.description;
        }
        
        document.getElementById('stat-clues').textContent = this.state.cluesFound.length;
        document.getElementById('stat-puzzles').textContent = this.state.puzzlesSolved.length;
        document.getElementById('stat-coop').textContent = `${this.state.cooperationScore}%`;
        
        const duration = Math.floor((this.state.endTime - this.state.startTime) / 1000);
        const mins = Math.floor(duration / 60);
        const secs = duration % 60;
        document.getElementById('stat-time').textContent = 
            `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
        
        this.ui.renderEndingAchievements(this.state.achievements);
        this.ui.renderCaseReview({
            cluesFound: this.state.cluesFound,
            puzzlesSolved: this.state.puzzlesSolved,
            misledClues: this.state.misledClues,
            duration: this.state.endTime - this.state.startTime
        });
    }
    
    saveNotebook(content) {
        this.state.notebook = content;
        localStorage.setItem('game_notebook', content);
    }
    
    loadNotebook() {
        return localStorage.getItem('game_notebook') || '';
    }
    
    switchRole() {
        this.state.currentRole = this.state.currentRole === 'detective' ? 'analyst' : 'detective';
        const roleInfo = GameConfig.getRole(this.state.currentRole);
        this.ui.showNotification(`切换为${roleInfo?.name || ''}`, 'info');
        this.updatePartnerInfo();
    }
}

window.SinglePlayerMode = SinglePlayerMode;
