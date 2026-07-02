require('dotenv').config();
const { Client, GatewayIntentBits, ChannelType, PermissionFlagsBits, REST, Routes, SlashCommandBuilder } = require('discord.js');
const express = require('express');

// سيرفر صغير لضمان بقاء الاستضافة (Uptime)
const app = express();
app.get('/', (req, res) => res.send('Bot is active!'));
app.listen(3000);

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent
    ]
});

const MASTER_VOICE_IDS = ['1521817999068368926', '1521817147834110122']; 
const CLIENT_ID = '1521813681204236298';
const BOT_TOKEN = process.env.BOT_TOKEN;

const temporaryChannels = new Map();

const getCommandsText = (member) => {
    return `**Welcome to your Custom Voice Channel! 🎉**\n\n` +
           `Hello ${member}, your private voice chat is ready. Manage your settings using these commands:\n\n` +
           `🔹 /rename : Rename your voice channel\n` +
           `🔹 /limit : Set the maximum number of users\n` +
           `🔹 /private /public : Toggle room privacy (Lock/Unlock)\n` +
           `🔹 /ban /unban : Ban or unban a specific user\n` +
           `🔹 /kick : Remove a user from the room\n` +
           `🔹 /mute /unmute : Control user microphones\n` +
           `🔹 /trust /untrust : Give or remove bypass permissions\n` +
           `🔹 /transfer : Pass ownership to a friend\n` +
           `🔹 /ping : Notify everyone in the room\n` +
           `🔹 /wipe : Delete the last 10 messages\n` +
           `🔹 /info : View channel diagnostic status\n` +
           `🔹 /commands : Show this help message again\n\n` +
           `*Custom Voice Bot • Type / to view all options*`;
};

client.once('ready', async () => {
    console.log(`✅ Bot is online as: ${client.user.tag}`);
    
    const commands = [
        new SlashCommandBuilder().setName('rename').setDescription('Rename your voice channel').addStringOption(opt => opt.setName('name').setDescription('New name').setRequired(true)),
        new SlashCommandBuilder().setName('limit').setDescription('Set max users').addIntegerOption(opt => opt.setName('count').setDescription('Max players').setRequired(true)),
        new SlashCommandBuilder().setName('private').setDescription('Lock channel'),
        new SlashCommandBuilder().setName('public').setDescription('Unlock channel'),
        new SlashCommandBuilder().setName('ban').setDescription('Ban user').addUserOption(opt => opt.setName('user').setDescription('User').setRequired(true)),
        new SlashCommandBuilder().setName('unban').setDescription('Unban user').addUserOption(opt => opt.setName('user').setDescription('User').setRequired(true)),
        new SlashCommandBuilder().setName('mute').setDescription('Mute user').addUserOption(opt => opt.setName('user').setDescription('User').setRequired(true)),
        new SlashCommandBuilder().setName('unmute').setDescription('Unmute user').addUserOption(opt => opt.setName('user').setDescription('User').setRequired(true)),
        new SlashCommandBuilder().setName('trust').setDescription('Trust user').addUserOption(opt => opt.setName('user').setDescription('User').setRequired(true)),
        new SlashCommandBuilder().setName('untrust').setDescription('Untrust user').addUserOption(opt => opt.setName('user').setDescription('User').setRequired(true)),
        new SlashCommandBuilder().setName('transfer').setDescription('Transfer ownership').addUserOption(opt => opt.setName('user').setDescription('New owner').setRequired(true)),
        new SlashCommandBuilder().setName('info').setDescription('Channel info'),
        new SlashCommandBuilder().setName('ping').setDescription('Ping members'),
        new SlashCommandBuilder().setName('wipe').setDescription('Wipe last 10 messages'),
        new SlashCommandBuilder().setName('kick').setDescription('Kick a user').addUserOption(opt => opt.setName('user').setDescription('User').setRequired(true)),
        new SlashCommandBuilder().setName('commands').setDescription('Show all commands description')
    ].map(command => command.toJSON());

    const rest = new REST({ version: '10' }).setToken(BOT_TOKEN);
    try {
        await rest.put(Routes.applicationCommands(CLIENT_ID), { body: commands });
        console.log('✅ Commands deployed successfully!');
    } catch (error) { console.error(error); }
});

client.on('voiceStateUpdate', async (oldState, newState) => {
    const member = newState.member;
    if (MASTER_VOICE_IDS.includes(newState.channelId)) {
        try {
            const newChannel = await newState.guild.channels.create({
                name: `🎙️ | ${member.displayName}`,
                type: ChannelType.GuildVoice,
                parent: newState.channel.parentId,
                permissionOverwrites: [{ id: newState.guild.roles.everyone.id, allow: [PermissionFlagsBits.Connect] }, { id: member.id, allow: [PermissionFlagsBits.ManageChannels, PermissionFlagsBits.MoveMembers, PermissionFlagsBits.MuteMembers, PermissionFlagsBits.DeafenMembers] }],
            });
            await member.voice.setChannel(newChannel);
            temporaryChannels.set(newChannel.id, member.id);
            await newChannel.send(getCommandsText(member));
        } catch (e) { console.error(e); }
    }
    if (oldState.channelId && temporaryChannels.has(oldState.channelId)) {
        const oldChannel = oldState.guild.channels.cache.get(oldState.channelId);
        if (oldChannel && oldChannel.members.size === 0) { await oldChannel.delete(); temporaryChannels.delete(oldState.channelId); }
    }
});

client.on('interactionCreate', async interaction => {
    if (!interaction.isChatInputCommand()) return;
    const { commandName, options, member, guild } = interaction;
    
    if (commandName === 'commands') {
        const voiceChannel = member.voice.channel;
        if (!voiceChannel || !temporaryChannels.has(voiceChannel.id)) return interaction.reply({ content: '❌ Need to be in your room.', ephemeral: true });
        return interaction.reply({ content: getCommandsText(member), ephemeral: true });
    }

    const voiceChannel = member.voice.channel;
    if (!voiceChannel || !temporaryChannels.has(voiceChannel.id)) return interaction.reply({ content: '❌ Need to be in your room.', ephemeral: true });
    if (temporaryChannels.get(voiceChannel.id) !== member.id) return interaction.reply({ content: '❌ Only host.', ephemeral: true });

    const targetUser = options.getMember('user');

    switch (commandName) {
        case 'rename': await voiceChannel.setName(options.getString('name')); await interaction.reply({ content: '✅ Renamed.', ephemeral: true }); break;
        case 'limit': await voiceChannel.setUserLimit(options.getInteger('count')); await interaction.reply({ content: '✅ Limit set.', ephemeral: true }); break;
        case 'private': await voiceChannel.permissionOverwrites.edit(guild.roles.everyone.id, { Connect: false }); await interaction.reply({ content: '🔒 Private.', ephemeral: true }); break;
        case 'public': await voiceChannel.permissionOverwrites.edit(guild.roles.everyone.id, { Connect: true }); await interaction.reply({ content: '🔓 Public.', ephemeral: true }); break;
        case 'ban': await voiceChannel.permissionOverwrites.edit(targetUser.id, { Connect: false }); if(voiceChannel.members.has(targetUser.id)) await targetUser.voice.disconnect(); await interaction.reply({ content: '🚫 Banned.', ephemeral: true }); break;
        case 'unban': await voiceChannel.permissionOverwrites.delete(targetUser.id); await interaction.reply({ content: '✅ Unbanned.', ephemeral: true }); break;
        case 'kick': await targetUser.voice.disconnect(); await interaction.reply({ content: '👞 Kicked.', ephemeral: true }); break;
        case 'mute': await targetUser.voice.setMute(true); await interaction.reply({ content: '🔇 Muted.', ephemeral: true }); break;
        case 'unmute': await targetUser.voice.setMute(false); await interaction.reply({ content: '🔊 Unmuted.', ephemeral: true }); break;
        case 'trust': await voiceChannel.permissionOverwrites.edit(targetUser.id, { Connect: true }); await interaction.reply({ content: '⭐ Trusted.', ephemeral: true }); break;
        case 'untrust': await voiceChannel.permissionOverwrites.delete(targetUser.id); await interaction.reply({ content: '❌ Untrusted.', ephemeral: true }); break;
        case 'transfer': temporaryChannels.set(voiceChannel.id, targetUser.id); await voiceChannel.permissionOverwrites.edit(targetUser.id, { ManageChannels: true, MoveMembers: true, MuteMembers: true }); await interaction.reply({ content: '👑 Transferred.' }); break;
        case 'ping': await interaction.reply({ content: `📣 Hey ${voiceChannel.members.map(m => m.toString()).join(' ')}, attention!` }); break;
        case 'wipe': const msgs = await interaction.channel.messages.fetch({ limit: 10 }); await interaction.channel.bulkDelete(msgs); await interaction.reply({ content: '🧹 Wiped.', ephemeral: true }); break;
        case 'info': const host = guild.members.cache.get(temporaryChannels.get(voiceChannel.id)); await interaction.reply({ content: `📊 Host: ${host ? host.displayName : 'Unknown'}`, ephemeral: true }); break;
    }
});

client.login(BOT_TOKEN);