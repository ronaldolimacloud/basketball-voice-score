import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
} from "expo-audio";
import React, { useEffect, useState } from 'react';
import {
  Alert,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { generateAPIUrl } from '../utils';

interface Player {
  id: string;
  name: string;
  points: number;
  rebounds: number;
  assists: number;
  steals: number;
  blocks: number;
  turnovers: number;
  fouls: number;
}

export default function BasketballTracker() {
  const [players, setPlayers] = useState<Player[]>([
    { id: '1', name: 'Player 1', points: 0, rebounds: 0, assists: 0, steals: 0, blocks: 0, turnovers: 0, fouls: 0 },
    { id: '2', name: 'Player 2', points: 0, rebounds: 0, assists: 0, steals: 0, blocks: 0, turnovers: 0, fouls: 0 },
    { id: '3', name: 'Player 3', points: 0, rebounds: 0, assists: 0, steals: 0, blocks: 0, turnovers: 0, fouls: 0 },
    { id: '4', name: 'Player 4', points: 0, rebounds: 0, assists: 0, steals: 0, blocks: 0, turnovers: 0, fouls: 0 },
    { id: '5', name: 'Player 5', points: 0, rebounds: 0, assists: 0, steals: 0, blocks: 0, turnovers: 0, fouls: 0 },
  ]);
  
  const [teamScore, setTeamScore] = useState(0);
  const [newPlayerName, setNewPlayerName] = useState('');
  const [editingPlayer, setEditingPlayer] = useState<string | null>(null);
  
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [isRecording, setIsRecording] = useState(false);
  const [lastTranscription, setLastTranscription] = useState("");
  const [lastDetectedPlayer, setLastDetectedPlayer] = useState("");

  useEffect(() => {
    (async () => {
      const status = await AudioModule.requestRecordingPermissionsAsync();
      if (!status.granted) {
        Alert.alert("Permission needed", "Please grant microphone permission");
        return;
      }
      await setAudioModeAsync({
        playsInSilentMode: true,
        allowsRecording: true,
        shouldPlayInBackground: true,
      });
    })();
  }, []);

  const startRecording = async () => {
    try {
      await recorder.prepareToRecordAsync();
      recorder.record();
      setIsRecording(true);
    } catch (e) {
      console.error(e);
      Alert.alert("Error", "Failed to start recording");
    }
  };

  const stopRecording = async () => {
    try {
      await recorder.stop();
      setIsRecording(false);
      const uri = recorder.uri; // e.g. file:///.../recording.m4a
      if (!uri) return;
      await transcribeAudio(uri);
    } catch (e) {
      console.error(e);
      Alert.alert("Error", "Failed to stop recording");
    }
  };

  const transcribeAudio = async (uri: string) => {
    try {
      const ext = uri.split(".").pop() ?? "m4a";
      const form = new FormData();
      form.append("audio", {
        uri,
        // use a sensible content-type for m4a containers
        type: ext === "m4a" ? "audio/mp4" : `audio/${ext}`,
        name: `recording.${ext}`,
      } as any);

      const res = await fetch(generateAPIUrl("/api/transcribe"), {
        method: "POST",
        body: form,
      });
      const json = await res.json();
      if (json.success) {
        setLastTranscription(json.text);
        parseBasketballCommand(json.text);
      } else {
        Alert.alert("Error", json.error || "Transcription failed");
      }
    } catch (e) {
      console.error(e);
      Alert.alert("Error", "Failed to transcribe audio");
    }
  };

  const numberWords: { [key: string]: number } = {
    'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5,
    'six': 6, 'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10
  };

  const parseBasketballCommand = (text: string) => {
    const lowerText = text.toLowerCase();
    console.log('Parsing command:', lowerText);

    // Find player name - improved matching
    let targetPlayer: Player | null = null;
    let bestMatch = '';
    
    for (const player of players) {
      const playerNameLower = player.name.toLowerCase();
      const firstName = playerNameLower.split(' ')[0];
      
      // Check for exact name match first
      if (lowerText.includes(playerNameLower)) {
        targetPlayer = player;
        bestMatch = playerNameLower;
        break;
      }
      
      // Check for first name match
      if (firstName.length > 2 && lowerText.includes(firstName)) {
        // Only use first name if it's longer than 2 chars to avoid false matches
        if (firstName.length > bestMatch.length) {
          targetPlayer = player;
          bestMatch = firstName;
        }
      }
    }

    console.log('Found player:', targetPlayer?.name || 'None', 'Best match:', bestMatch);
    
    // Update the detected player for debugging
    setLastDetectedPlayer(targetPlayer ? `${targetPlayer.name} (ID: ${targetPlayer.id})` : 'No player detected');

    // Points scoring patterns
    if (lowerText.includes('three') || lowerText.includes('3 point') || lowerText.includes('three point')) {
      const points = 3;
      const andOne = lowerText.includes('and one') || lowerText.includes('and 1');
      updatePlayerStat(targetPlayer?.id, 'points', points + (andOne ? 1 : 0));
      return;
    }

    if (lowerText.includes('two') || lowerText.includes('2 point') || lowerText.includes('two point')) {
      const points = 2;
      const andOne = lowerText.includes('and one') || lowerText.includes('and 1');
      updatePlayerStat(targetPlayer?.id, 'points', points + (andOne ? 1 : 0));
      return;
    }

    if (lowerText.includes('free throw') || lowerText.includes('ft') || lowerText.includes('foul shot')) {
      updatePlayerStat(targetPlayer?.id, 'points', 1);
      return;
    }

    // Check for number words in points
    for (const [word, value] of Object.entries(numberWords)) {
      if (lowerText.includes(`${word} point`)) {
        const andOne = lowerText.includes('and one') || lowerText.includes('and 1');
        updatePlayerStat(targetPlayer?.id, 'points', value + (andOne ? 1 : 0));
        return;
      }
    }

    // Other stats
    if (lowerText.includes('rebound')) {
      updatePlayerStat(targetPlayer?.id, 'rebounds', 1);
      return;
    }

    if (lowerText.includes('assist')) {
      updatePlayerStat(targetPlayer?.id, 'assists', 1);
      return;
    }

    if (lowerText.includes('steal')) {
      updatePlayerStat(targetPlayer?.id, 'steals', 1);
      return;
    }

    if (lowerText.includes('block')) {
      updatePlayerStat(targetPlayer?.id, 'blocks', 1);
      return;
    }

    if (lowerText.includes('turnover')) {
      updatePlayerStat(targetPlayer?.id, 'turnovers', 1);
      return;
    }

    if (lowerText.includes('foul')) {
      updatePlayerStat(targetPlayer?.id, 'fouls', 1);
      return;
    }

    // Fallback: if no player found but we have a scoring pattern, add to team score
    if (!targetPlayer) {
      let points = 0;
      if (lowerText.includes('three')) points = 3;
      else if (lowerText.includes('two')) points = 2;
      else if (lowerText.includes('free throw') || lowerText.includes('ft')) points = 1;
      
      if (points > 0) {
        setTeamScore(prev => prev + points);
        Alert.alert('Score Added', `Added ${points} points to team score. Assign to a player later if needed.`);
        return;
      }
    }

    console.log('Command not recognized:', lowerText);
  };

  const updatePlayerStat = (playerId: string | undefined, stat: keyof Omit<Player, 'id' | 'name'>, value: number) => {
    if (!playerId) {
      Alert.alert('Player not found', 'Could not identify the player from the voice command.');
      return;
    }

    setPlayers(prevPlayers => 
      prevPlayers.map(player => 
        player.id === playerId 
          ? { ...player, [stat]: player[stat] + value }
          : player
      )
    );

    // Update team score for points
    if (stat === 'points') {
      setTeamScore(prev => prev + value);
    }
  };

  const resetGame = () => {
    Alert.alert(
      'Reset Game',
      'Are you sure you want to reset all stats?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: () => {
            setPlayers(players.map(player => ({
              ...player,
              points: 0,
              rebounds: 0,
              assists: 0,
              steals: 0,
              blocks: 0,
              turnovers: 0,
              fouls: 0
            })));
            setTeamScore(0);
            setLastTranscription('');
          }
        }
      ]
    );
  };

  const updatePlayerName = (playerId: string, newName: string) => {
    setPlayers(prevPlayers =>
      prevPlayers.map(player =>
        player.id === playerId ? { ...player, name: newName } : player
      )
    );
    setEditingPlayer(null);
  };

  const calculateTotalPoints = () => {
    return players.reduce((total, player) => total + player.points, 0);
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scrollView}>
        <Text style={styles.title}>Basketball Voice Tracker</Text>
        
        {/* Instructions */}
        <View style={styles.instructionsContainer}>
          <Text style={styles.instructionsTitle}>How to Use:</Text>
          <Text style={styles.instructionsText}>1. Tap player names below to edit them (e.g., "Rafa", "James")</Text>
          <Text style={styles.instructionsText}>2. Record voice commands like "Rafa scored two points" or "James had a block"</Text>
        </View>
        
        {/* Team Score */}
        <View style={styles.scoreContainer}>
          <Text style={styles.scoreText}>Team Score: {teamScore}</Text>
          <Text style={styles.scoreText}>Player Total: {calculateTotalPoints()}</Text>
        </View>

        {/* Recording Controls */}
        <View style={styles.recordingContainer}>
          <TouchableOpacity
            style={[styles.recordButton, isRecording && styles.recordingButton]}
            onPress={isRecording ? stopRecording : startRecording}
          >
            <Text style={styles.recordButtonText}>
              {isRecording ? 'Stop Recording' : 'Start Recording'}
            </Text>
          </TouchableOpacity>
          
          {lastTranscription ? (
            <View style={styles.transcriptionContainer}>
              <Text style={styles.transcriptionLabel}>Last Command:</Text>
              <Text style={styles.transcriptionText}>{lastTranscription}</Text>
              {lastDetectedPlayer ? (
                <>
                  <Text style={styles.transcriptionLabel}>Detected Player:</Text>
                  <Text style={styles.transcriptionText}>{lastDetectedPlayer}</Text>
                </>
              ) : null}
            </View>
          ) : null}
        </View>

        {/* Players List */}
        <View style={styles.playersContainer}>
          <Text style={styles.sectionTitle}>Players</Text>
          {players.map(player => (
            <View key={player.id} style={styles.playerCard}>
              <View style={styles.playerHeader}>
                {editingPlayer === player.id ? (
                  <TextInput
                    style={styles.playerNameInput}
                    value={newPlayerName}
                    onChangeText={setNewPlayerName}
                    onSubmitEditing={() => updatePlayerName(player.id, newPlayerName)}
                    onBlur={() => {
                      updatePlayerName(player.id, newPlayerName);
                    }}
                    autoFocus
                  />
                ) : (
                  <TouchableOpacity
                    onPress={() => {
                      setEditingPlayer(player.id);
                      setNewPlayerName(player.name);
                    }}
                  >
                    <Text style={styles.playerName}>{player.name}</Text>
                  </TouchableOpacity>
                )}
              </View>
              
              <View style={styles.statsGrid}>
                <View style={styles.statItem}>
                  <Text style={styles.statValue}>{player.points}</Text>
                  <Text style={styles.statLabel}>PTS</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={styles.statValue}>{player.rebounds}</Text>
                  <Text style={styles.statLabel}>REB</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={styles.statValue}>{player.assists}</Text>
                  <Text style={styles.statLabel}>AST</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={styles.statValue}>{player.steals}</Text>
                  <Text style={styles.statLabel}>STL</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={styles.statValue}>{player.blocks}</Text>
                  <Text style={styles.statLabel}>BLK</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={styles.statValue}>{player.turnovers}</Text>
                  <Text style={styles.statLabel}>TO</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={styles.statValue}>{player.fouls}</Text>
                  <Text style={styles.statLabel}>PF</Text>
                </View>
              </View>
            </View>
          ))}
        </View>

        {/* Reset Button */}
        <TouchableOpacity style={styles.resetButton} onPress={resetGame}>
          <Text style={styles.resetButtonText}>Reset Game</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  scrollView: {
    flex: 1,
    padding: 16,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 16,
    color: '#333',
  },
  instructionsContainer: {
    backgroundColor: '#e3f2fd',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
  },
  instructionsTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1976d2',
    marginBottom: 6,
  },
  instructionsText: {
    fontSize: 12,
    color: '#1565c0',
    marginBottom: 2,
  },
  scoreContainer: {
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 8,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  scoreText: {
    fontSize: 18,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 4,
    color: '#333',
  },
  recordingContainer: {
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 8,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  recordButton: {
    backgroundColor: '#007AFF',
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  recordingButton: {
    backgroundColor: '#FF3B30',
  },
  recordButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  transcriptionContainer: {
    marginTop: 12,
    padding: 12,
    backgroundColor: '#f8f9fa',
    borderRadius: 6,
  },
  transcriptionLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#666',
    marginBottom: 4,
  },
  transcriptionText: {
    fontSize: 14,
    color: '#333',
  },
  playersContainer: {
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 12,
    color: '#333',
  },
  playerCard: {
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 8,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  playerHeader: {
    marginBottom: 12,
  },
  playerName: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
  },
  playerNameInput: {
    fontSize: 18,
    fontWeight: '600',
    color: '#333',
    borderBottomWidth: 1,
    borderBottomColor: '#007AFF',
    paddingBottom: 2,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  statItem: {
    alignItems: 'center',
    width: '14%',
    marginBottom: 8,
  },
  statValue: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  statLabel: {
    fontSize: 10,
    color: '#666',
    marginTop: 2,
  },
  resetButton: {
    backgroundColor: '#FF3B30',
    padding: 16,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 16,
  },
  resetButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});