class Game {
    constructor() {
        this.ws = new WebSocketHandler();
        this.ui = new UIController();
        this.logic = null;
        this.singlePlayer = null;
        this.isSinglePlayerMode = false;
    }
    
    async init() {
        this.ui.init();
        
        this.logic = new GameLogic(this.ws, this.ui);
        this.singlePlayer = new SinglePlayerMode(this.ui);
        window.game = this;
        
        await this.logic.initialize();
        await this.singlePlayer.initialize();
        
        this.setupUICallbacks();
        
        await this.connectToServer();
        
        setTimeout(() => {
            this.ui.showScreen('menu');
        }, 2000);
    }
    
    async connectToServer() {
        try {
            await this.ws.connect();
            console.log('已连接到服务器');
        } catch (error) {
            console.error('连接服务器失败:', error);
            this.ui.showNotification('多人模式需要服务器运行，单人模式可直接使用', 'info');
        }
    }
    
    setupUICallbacks() {
        this.ui.onSelectRole = async (role, playerName) => {
            if (this.isSinglePlayerMode) {
                this.singlePlayer.startSinglePlayer(role);
                return;
            }
            
            try {
                if (this.ui.isCreatingRoom) {
                    const data = await this.ws.createRoom(playerName, role);
                    console.log('房间创建成功:', data);
                } else {
                    const roomId = document.getElementById('room-code')?.value?.toUpperCase();
                    if (!roomId || roomId.length !== 6) {
                        this.ui.showNotification('请输入有效的6位房间代码', 'warning');
                        return;
                    }
                    const data = await this.ws.joinRoom(roomId, playerName, role);
                    console.log('加入房间成功:', data);
                    this.ui.elements.joinModal?.classList.add('hidden');
                }
            } catch (error) {
                this.ui.showNotification(error.message, 'error');
            }
        };
        
        this.ui.onReady = () => {
            if (this.isSinglePlayerMode) return;
            this.logic.setReady();
            this.ui.elements.btnReady.disabled = true;
            this.ui.elements.btnReady.textContent = '等待对方准备...';
        };
        
        this.ui.onLeaveLobby = () => {
            this.ws.disconnect();
            this.ui.showScreen('menu');
        };
        
        this.ui.onInvestigate = (objectId) => {
            if (this.isSinglePlayerMode) {
                this.singlePlayer.investigateObject(objectId);
            } else {
                this.logic.investigateObject(objectId);
            }
        };
        
        this.ui.onSendChat = (content) => {
            if (this.isSinglePlayerMode) {
                this.singlePlayer.sendChatMessage(content);
            } else {
                this.logic.sendChatMessage(content);
            }
        };
        
        this.ui.onSaveNotebook = (content) => {
            if (this.isSinglePlayerMode) {
                this.singlePlayer.saveNotebook(content);
            } else {
                this.logic.saveNotebook(content);
            }
        };
        
        this.ui.onShowCoop = () => {
            let level;
            if (this.isSinglePlayerMode) {
                level = GameConfig.getLevel(this.singlePlayer.state.currentLevel);
            } else {
                level = GameConfig.getLevel(this.logic.state.currentLevel);
            }
            if (level?.coopInteractions) {
                this.ui.showCoopOptions(level.coopInteractions);
            }
        };
        
        this.ui.onRequestCoop = (interactionId) => {
            if (this.isSinglePlayerMode) {
                this.singlePlayer.completeCoop(interactionId);
                this.ui.elements.coopPanel?.classList.add('hidden');
            } else {
                this.logic.requestCoopInteraction(interactionId);
            }
        };
        
        this.ui.onAcceptCoop = (data) => {
            if (!this.isSinglePlayerMode) {
                this.logic.acceptCoopRequest(data);
            }
        };
        
        this.ui.elements.btnJoinConfirm?.addEventListener('click', async () => {
            const roomId = this.ui.elements.roomCodeInput?.value?.toUpperCase();
            if (!roomId || roomId.length !== 6) {
                this.ui.showNotification('请输入有效的6位房间代码', 'warning');
                return;
            }
            
            this.ui.isCreatingRoom = false;
            this.isSinglePlayerMode = false;
            this.ui.showScreen('roleSelect');
            this.ui.elements.joinModal?.classList.add('hidden');
        });
        
        document.getElementById('btn-single-player')?.addEventListener('click', () => {
            this.isSinglePlayerMode = true;
            this.ui.showScreen('roleSelect');
        });
        
        this.setupRoleSwitchButton();
    }
    
    setupRoleSwitchButton() {
        const switchBtn = document.createElement('button');
        switchBtn.id = 'btn-switch-role';
        switchBtn.className = 'btn btn-action';
        switchBtn.innerHTML = '<span class="btn-icon">🔄</span><span class="btn-text">切换角色</span>';
        switchBtn.style.display = 'none';
        
        const actionButtons = document.querySelector('.action-buttons');
        if (actionButtons) {
            actionButtons.appendChild(switchBtn);
        }
        
        switchBtn.addEventListener('click', () => {
            if (this.isSinglePlayerMode) {
                this.singlePlayer.switchRole();
            }
        });
        
        const originalShowGameScreen = this.ui.showGameScreen.bind(this.ui);
        this.ui.showGameScreen = () => {
            originalShowGameScreen();
            if (this.isSinglePlayerMode) {
                switchBtn.style.display = 'inline-flex';
            } else {
                switchBtn.style.display = 'none';
            }
        };
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const game = new Game();
    game.init();
});
